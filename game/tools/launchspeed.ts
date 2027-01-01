// node --experimental-transform-types tools/launchspeed.ts [matches per group] [root of another copy] - does the ball ever leave anything faster or steeper than it could?
// 1. shots from everywhere in front of the goal, down to the line itself: on the grass, first time, volleys, headers, for a person and for the computer
// 2. what does not strike it but only stands there: post and bar, a leg, a chest, a head
// 3. whole matches: everything that has sent the ball another way, how fast and how high it went
// 4. crosses in open play from 12 to 48 metres, low and high, for a person and for the computer: how hard, and do they still get there?
// With a second argument the same is played with the game of another copy, to compare before and after.
// Every limit is measured here on purpose, not imported from the game; the exit code is 1 when one of them is broken. Takes a few minutes
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Sim as Game } from '../src/game/sim.ts';
import type { Ball, BtnName, Input, KickKind } from '../src/game/types.ts';

const ROOT = process.argv[3] ? pathToFileURL(resolve(process.argv[3]) + '/') : new URL('../', import.meta.url), load = (file: string) => import(new URL(`src/${file}`, ROOT).href);
const { Sim } = (await load('game/sim.ts')) as typeof import('../src/game/sim.ts'), { F } = (await load('game/field.ts')) as typeof import('../src/game/field.ts'), { Rng } = (await load('core/math.ts')) as typeof import('../src/core/math.ts');
const { BTNS, newInput } = (await load('game/types.ts')) as typeof import('../src/game/types.ts'), { contact, deflect } = (await load('game/deflection.ts')) as typeof import('../src/game/deflection.ts'), { rebound } = (await load('game/strike.ts')) as typeof import('../src/game/strike.ts');

const MATCHES = +(process.argv[2] ?? 40), DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, t0 = Date.now();
const LIMIT = {
  /** m: a goalkeeper's longest punt climbs to eight, and nothing gets higher than half as much again */ top: 12,
  /** m/s over everything, up and along: off a boot, and off a forehead */ boot: 46, head: 28,
  /** m/s: post, leg and open hand only give back what has come */ gain: 0.5,
  /** a cross in open play, m/s over everything; m it may come down beside the man it is for, a low one of up to NEAR metres is with him after so many seconds; m/s between a person's and the computer's */ cross: 34, beside: 2.5, near: 22, soon: 0.95, same: 1,
};
let bad = 0; const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); };
const top = (a: number[]) => a.reduce((x, y) => Math.max(x, y), 0), part = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0, num = (x: number, w = 6, d = 1) => x.toFixed(d).padStart(w);
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };

/** the ball has been sent another way */
interface Turn {
  by: string; /** a strike at goal */ shot: boolean; /** m/s: as it came; as it left, in all, over the grass and upwards */ came: number; pace: number; flat: number; up: number; /** degrees over the grass */ climb: number;
  /** m: how high it gets if nobody meets it, and to the goal line it goes for */ peak: number; away: number; /** change of its velocity in that one step, as a multiple of g */ jerk: number; /** seconds the kick was meant to take and metres it was meant to go, 0 = it was none */ T: number; far: number; at: string;
}
/** as high as it gets from here with weight and air. What goes in between the posts stays under the roof of the net */
function summit(s: Game): number {
  const q = s.ghost(); while (q.vy > 0) { const x = Math.abs(q.x), { y, z } = q; s.fly(q, DT, false); const X = Math.abs(q.x), k = (F.HX - x) / (X - x || 1), at = y + (q.y - y) * k; if (x < F.HX && X >= F.HX && at < F.GH && Math.abs(z + (q.z - z) * k) < F.GW) return at; } return q.y;
}
function turn(s: Game, by: string, was: number[], more: Partial<Turn> = {}): Turn {
  const b = s.ball, flat = hyp(b.vx, b.vz);
  return { by, shot: false, came: hyp(...was), pace: hyp(flat, b.vy), flat, up: b.vy, climb: Math.atan2(b.vy, flat) * DEG, peak: summit(s), away: F.HX - b.x * Math.sign(b.vx || 1), jerk: hyp(b.vx - was[0], b.vy - was[1], b.vz - was[2]) / DT / 9.81, T: 0, far: 0, at: '', ...more };
}
/** plays a game step by step and tells what has turned the ball */
class Eye {
  s: Game; I = newInput(); private why = ''; private shot = false; private T = 0; private far = 0;
  constructor(s: Game) {
    this.s = s; const S = s as any, launch = S.launch.bind(s), emit = s.emit.bind(s); S.launch = (x: number, y: number, z: number, T: number, most?: number) => { this.T = T; this.far = hyp(x - s.ball.x, z - s.ball.z); launch(x, y, z, T, most); };
    s.emit = (e) => { emit(e); if (e.e === 'kick') { this.why = e.kind; this.shot = !!s.ball.shot; } else if (!this.why && (e.e === 'save' || e.e === 'block' || e.e === 'post' || e.e === 'touch' || e.e === 'steal' || e.e === 'goal')) this.why = e.e === 'save' ? `save ${e.kind}` : e.e; };
  }
  step(at = ''): Turn | null {
    const { s, I } = this, b = s.ball, q = s.ghost(), held = !!b.owner; this.why = ''; this.shot = false; this.T = this.far = 0; if (!held) for (let i = 0; i < 2; i++) s.fly(q, DT / 2, false);
    s.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; s.events.length = 0; const kick = !!Sim.HIT[this.why as KickKind];
    if (b.owner || (!kick && (held || hyp(b.vx - q.vx, b.vy - q.vy, b.vz - q.vz) < 0.6)) || s.phase === 'setpiece' || s.phase === 'kickoff') return null; return turn(s, this.why || '?', [q.vx, q.vy, q.vz], { shot: this.shot, ...(kick && { T: this.T, far: this.far }), at });
  }
}
const HEAD = `${''.padEnd(20)}   adet  gelen | 3B orta    %99  ençok | yatay  dikey  açı° | ivme g | tepe orta   %99  ençok`;
const row = (name: string, a: Turn[]) => { const of = (f: (t: Turn) => number) => a.map(f); return `${name.padEnd(20)}${String(a.length).padStart(7)} ${num(top(of((t) => t.came)))} | ${num(part(of((t) => t.pace), 0.5), 7)} ${num(part(of((t) => t.pace), 0.99))} ${num(top(of((t) => t.pace)))} |${num(top(of((t) => t.flat)))} ${num(top(of((t) => t.up)))} ${num(top(of((t) => t.climb)), 5, 0)} |${num(top(of((t) => t.jerk)), 7, 0)} | ${num(part(of((t) => t.peak), 0.5), 9)} ${num(part(of((t) => t.peak), 0.99), 5)} ${num(top(of((t) => t.peak)))}`; };
const what = (t: Turn) => (t.shot ? 'şut: ' : '') + t.by, tell = (t: Turn) => `${t.at || what(t)}: çizgiye ${t.away.toFixed(1)} m, ${t.T ? `hedef ${t.far.toFixed(1)} m ${t.T.toFixed(2)} s, ` : ''}${t.came.toFixed(1)} → ${t.pace.toFixed(1)} m/s (yatay ${t.flat.toFixed(1)}, dikey ${t.up.toFixed(1)}), ${t.climb.toFixed(0)}°, tepe ${t.peak.toFixed(1)} m`, most = <T extends Turn>(a: T[], f: (t: T) => number) => a.reduce((x, y) => (f(y) > f(x) ? y : x));
const low = (name: string, a: Turn[]) => { const over = a.filter((t) => t.peak > LIMIT.top); check(`${name}: hiçbiri ${LIMIT.top} metreyi aşmaz`, !over.length, `${over.length}/${a.length}, en yüksek ${tell(most(a, (t) => t.peak))}`); };
const calm = (name: string, a: Turn[], limit: number) => { const over = a.filter((t) => t.pace > limit); check(`${name}: en çok ${limit} m/s`, !over.length, `${over.length}/${a.length}, en hızlı ${tell(most(a, (t) => t.pace))}`); };

// ------------------------------------------------------------------ 1. shots
const HOWS = ['yerden', 'FIRTINA', 'gelişine', 'vole', 'kafa'] as const; type How = (typeof HOWS)[number];
/** m to the goal line, m off the middle, steps the button is held: a tap .. past the green of the bar */
const FROM = [0.6, 1.2, 2, 3, 4.5, 6.5, 9, 13, 20], OFF = [0, 2.6, 5], HOLD = [10, 24, 32, 46], LEVEL = [0.45, 0.76, 0.95], EACH = 12;
interface Try extends Turn { how: How; D: number; goal: boolean }
/** One man in front of the goal, the keeper on his line, in half of them a rival at his back. `team` 0 = a person with real buttons, 1 = the computer */
function shoot(how: How, D: number, off: number, team: 0 | 1, held: number, seed: number): Try | null {
  const end = seed & 1 ? 1 : -1, side = seed & 2 ? 1 : -1, x = end * (F.HX - D), z = side * off, air = how === 'gelişine' || how === 'vole' || how === 'kafa', N = 30 /* steps a cross is on its way */, from = air ? N - 26 : 8;
  const s = new Sim({ half: 600, difficulty: LEVEL[seed % 3], seed, human: true, seats: [0] }, [0.8, 0.8]), eye = new Eye(s), b = s.ball, p = s.ps[team * 11 + 9]; s.phase = 'play'; s.set = null; s.dir = team ? [-end, end] : [end, -end]; s.sinceKick = s.now = 1; s.meter[team] = how === 'FIRTINA' ? 1 : 0;
  for (const q of s.ps) Object.assign(q, { x: s.dir[q.team] * (q.idx ? -22 : 0.8 - F.HX), z: q.idx ? (q.idx - 5.5) * 5 : 0, cool: 0 }); s.gk(1 - team).z = Math.max(-2.5, Math.min(2.5, z * 0.6)); if (seed & 4) Object.assign(s.ps[(1 - team) * 11 + 3], { x: x - end * 1.2, z }); Object.assign(p, { x, z, face: Math.atan2(end * F.HX - x, -z) }); if (!team) s.ctrl = p;
  if (!air) { s.putBall(x + Math.sin(p.face) * 0.5, z + Math.cos(p.face) * 0.5); s.gain(p); } else { s.putBall(x - end * 2, z + side * 13); Object.assign(b, { y: 0.5, last: s.ps[team * 11 + 8], lastTeam: team }); (s as any).launch(x + end * 0.35, how === 'kafa' ? 1.95 : how === 'vole' ? 0.85 : F.BALL, z, N * DT); }
  let t: Try | null = null; for (let i = 0, after = 0; i < 160 && after < 50; i++) {
    if (team) { if (!air && i === from) s.startKick(p, 'shot', held / 50, 0, (seed % 5) - 2, null); } else { s.ctrl = p; hold(eye.I, 'shoot', !t && i >= from && i < from + (air ? Math.min(held, 24) : held)); }
    const q = eye.step(); if (!t && q?.shot && b.last === p) t = { ...q, how, D, goal: false, at: `${how} ${D} m, yana ${off}, ${team ? 'bilgisayar' : 'kişi'}, ${held} adım, tohum ${seed}` }; if (t) { after++; if (s.phase === 'goal') t.goal = true; if (s.phase !== 'play') break; }
  } return t;
}
{
  const tries: Try[] = []; let seed = 1; for (const how of HOWS) for (const D of FROM) for (const off of OFF) for (const team of [0, 1] as const) for (const held of HOLD) for (let n = 0; n < EACH; n++) { const t = shoot(how, D, off, team, held, seed++); if (t) tries.push(t); }
  console.log(`1. ŞUTLAR  (${tries.length} şut; m/s, ivme = bir adımdaki hız değişimi, tepe = kimse değmezse çıkacağı yükseklik, m; süre = kaleye varması istenen en kısa süre, s)\n${HEAD} |  gol   süre`);
  for (const how of HOWS) for (const D of FROM) { const a = tries.filter((t) => t.how === how && t.D === D); if (a.length) console.log(`${row(`${how} ${D} m`, a)} |${`%${((100 * a.filter((t) => t.goal).length) / a.length).toFixed(1)}`.padStart(6)} ${num(Math.min(...a.map((t) => t.T)), 5, 2)}`); }
  for (const how of HOWS) low(how, tries.filter((t) => t.how === how)); calm('ayakla', tries.filter((t) => t.how !== 'kafa'), LIMIT.boot); console.log(`  ${tries.filter((t) => t.goal).length} gol, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

// ------------------------------------------------------------------ 2. what is only in its way
{
  const still: Turn[] = [], bare = () => { const s = new Sim({ half: 600, difficulty: 0.76, seed: 1, human: false }, [0.8, 0.8]); s.phase = 'play'; s.set = null; for (const q of s.ps) q.off = true; return s; };
  /** straight at the frame from 9 m, nobody there. `y`, `z` = where it is aimed at on the line */
  const wood = (v: number, y: number, z: number) => { const s = bare(), eye = new Eye(s); s.putBall(F.HX - 9, 0); s.ball.y = 0.3; (s as any).launch(F.HX, y, z, 9 / v); for (let i = 0; i < 60; i++) { const t = eye.step(); if (t?.by === 'post') { still.push({ ...t, by: z ? 'yan direk' : 'üst direk' }); return; } } };
  for (const v of [12, 18, 24, 30, 36, 42]) for (let i = -20; i <= 20; i++) { wood(v, F.GH + i * 0.0125, 0); wood(v, 1.2, F.GW + i * 0.0125); }
  const s = bare(), R = new Rng(5), p = s.ps[14], b = s.ball; for (let i = 0; i < 20000; i++) {
    const v = R.range(10, 44), rise = R.range(-0.2, 0.5), put = (): Ball => Object.assign(b, { x, y, z: -0.6, vx: 0, vy: Math.sin(rise) * v, vz: Math.cos(rise) * v }), x = R.range(-0.5, 0.5), y = R.range(F.BALL, 1.9), was = [0, Math.sin(rise) * v, Math.cos(rise) * v];
    Object.assign(p, { x: 0, z: 0, vx: R.range(-5, 5), vz: R.range(-5, 5), face: R.range(-3.1, 3.1), state: i & 1 ? 'block' : 'move', clip: 'block', t: R.range(0, 0.4) }); const c = contact(put(), p); if (c) { [b.vx, b.vy, b.vz] = deflect(b, p, c, R); b.y = c.y; still.push(turn(s, i & 1 ? 'bacak (blok)' : 'gövde', was)); }
    if (y > 1.2 && Math.abs(x) < 0.24) { [b.vx, b.vy, b.vz] = rebound(put(), p, x, -Math.sqrt(0.0576 - x * x)); still.push(turn(s, 'baş ve göğüs', was)); }
  }
  const names = [...new Set(still.map((t) => t.by))]; console.log(`\n2. YALNIZ YOLUNDA DURANLAR\n${HEAD}`); for (const by of names) console.log(row(by, still.filter((t) => t.by === by))); low('sekme', still); const gain = still.filter((t) => t.pace > t.came + LIMIT.gain); check('geldiğinden hızlı gitmez', !gain.length, `${gain.length}/${still.length}`);
}

// ------------------------------------------------------------------ 3. matches
/** Somebody at the keyboard who is only interested in goals: runs at them, shoots from everywhere, sends it in from the wing and goes for everything in the air */
class Hand {
  private R: InstanceType<typeof Rng>; private key: BtnName | '' = ''; private left = 0; private wait = 20; constructor(seed: number) { this.R = new Rng(seed); }
  step(s: Game, I: Input) {
    const { R } = this, p = s.ctrl, b = s.ball, gx = s.goalX(0), dg = hyp(gx - p.x, p.z), own = b.owner === p || (s.set?.taker === p && s.set.ready), wing = Math.abs(p.z) > 11, x = own ? gx - s.dir[0] * (wing ? 7 : 1) - p.x : b.x + b.vx * 0.2 - p.x, z = own ? (wing ? 0 : -p.z * 0.6) : b.z + b.vz * 0.2 - p.z, l = hyp(x, z) || 1;
    I.mx = x / l; I.mz = z / l; I.sprint = !own || dg > 20; this.wait--; if (--this.left < 0) this.key = '';
    if (!this.key && this.wait < 0) {
      if (own && wing && dg < 27) this.go('lob', R.int(3, 20)); else if (own && dg < 19 && R.chance(0.12)) this.go('shoot', R.int(6, 46)); else if (own ? !!s.set || s.space(p.x, p.z, 1) < 2.2 : b.target === p && R.chance(0.03)) this.go('pass', R.int(3, 26));
      else if (!b.owner && b.y > 0.4 && hyp(gx - b.x, b.z) < 16) this.go('shoot', R.int(6, 24)); else if (b.owner?.team && hyp(b.x - p.x, b.z - p.z) < 3 && R.chance(0.05)) this.go('tackle', 4);
    }
    for (const k of BTNS) hold(I, k, this.key === k);
  }
  private go(k: BtnName, n: number) { this.key = k; this.left = n; this.wait = n + this.R.int(8, 30); }
}
{
  const all: Turn[] = [], GROUPS: [string, boolean, number][] = [['KOLAY', true, 0.45], ['ORTA', true, 0.76], ['ZOR', true, 0.95], ['bilgisayar', false, 0.76]], G = MATCHES * GROUPS.length; let shots = 0, goals = 0, high = 0, after = '';
  GROUPS.forEach(([name, human, difficulty], g) => { for (let n = 0; n < MATCHES; n++) {
    const s = new Sim({ half: 110, difficulty, seed: 4000 + g * 500 + n, human }, [0.8, 0.8]), eye = new Eye(s), H = new Hand(77 + g * 500 + n); s.wet = n % 3 === 2 ? 1 : 0; s.setPhase('kickoff'); let last = '';
    for (let i = 0; i < 40000 && s.phase !== 'full' && !s.so; i++) {
      if (human) H.step(s, eye.I); const live = s.phase === 'play', t = eye.step(`${name} ${n}, adım ${i}`); if (t && live) { all.push(t); last = `${what(t)}, ${t.at}`; } if (s.ball.y > high) { high = s.ball.y; after = last; }
      if (s.phase === 'goal' && s.phaseT > 0.5) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    }
    shots += s.stats.shots[0] + s.stats.shots[1]; goals += s.score[0] + s.score[1];
  } });
  console.log(`\n3. MAÇLAR  (${G} maç, maç başına ${(shots / G).toFixed(2)} şut, ${(goals / G).toFixed(2)} gol; topun gerçekten çıktığı en yüksek yer ${high.toFixed(1)} m: ${after})\n${HEAD}`);
  for (const name of [...new Set(all.map(what))].sort()) console.log(row(name, all.filter((t) => what(t) === name))); const list = (title: string, a: Turn[], f: (t: Turn) => number, n = 8) => { console.log(`  ${title}`); for (const t of [...a].sort((x, y) => f(y) - f(x)).slice(0, n)) console.log(`    ${what(t).padEnd(14)} ${tell(t)}`); };
  list('en yüksekler', all, (t) => t.peak); list('şut dışında en hızlılar', all.filter((t) => !t.shot), (t) => t.pace);
  const heads = all.filter((t) => t.by === 'header'), back = all.filter((t) => t.by === 'post' || t.by === 'block' || (t.by.startsWith('save') && t.by !== 'save punch')), gain = back.filter((t) => t.pace > t.came + LIMIT.gain); low('maçta', all); calm('ayakla', all.filter((t) => Sim.HIT[t.by as KickKind] && t.by !== 'header'), LIMIT.boot); calm('kafayla', heads, LIMIT.head); check('direk, blok ve eldiven topu hızlandırmaz', !gain.length, `${gain.length}/${back.length}${gain[0] ? ` ${tell(gain[0])}` : ''}`);
  const crosses = all.filter((t) => t.by === 'cross'); list('en hızlı ortalar', crosses, (t) => t.pace); if (crosses.length) calm('açık oyunda orta', crosses, LIMIT.cross);
}

// ------------------------------------------------------------------ 4. crosses in open play
/** m from the crosser to the man it is for */
const ACROSS = [12, 17, 22, 26, 30, 35, 40, 45, 48], SERVES = 16;
interface Served extends Turn { D: number; low: boolean; team: 0 | 1; /** m: as near as it comes to where he stood when it was struck, no higher than he gets, and s until then */ beside: number; when: number; /** he has got to it, and he has thrown himself at it */ met: boolean; dive: boolean }
/** From six metres in front of the goal line to somebody who stands behind the ball or runs in at `run` m/s, nobody else near. `team` 0 = a person with real buttons, who also goes for it with D half a second before it is there when he runs, 1 = the computer */
function serve(D: number, low: boolean, team: 0 | 1, seed: number, run = 0): Served | null {
  const end = seed & 1 ? 1 : -1, side = seed & 2 ? 1 : -1, x = end * (F.HX - 6), back = run ? 5.4 : 4, over = Math.sqrt(D * D - back * back), wide = Math.min(30, Math.max(12, over * 0.65)), from = 8;
  const s = new Sim({ half: 600, difficulty: LEVEL[seed % 3], seed, human: true, seats: [0] }, [0.8, 0.8]), eye = new Eye(s), b = s.ball, p = s.ps[team * 11 + 8], q = s.ps[team * 11 + 9], spot = { x: run ? end * (F.HX - 16) : x - end * 4, z: side * (wide - over), vx: end * run, vz: 0, ...(run && { face: (end * Math.PI) / 2 }) }; s.phase = 'play'; s.set = null; s.dir = team ? [-end, end] : [end, -end]; s.sinceKick = s.now = 1;
  for (const o of s.ps) Object.assign(o, { x: -end * 22, z: (o.idx - 5.5) * 5, cool: 0 }); s.gk(1 - team).off = true; Object.assign(p, { x, z: side * wide, face: Math.atan2(-end * 4, -side * over) }); s.putBall(p.x + Math.sin(p.face) * 0.5, p.z + Math.cos(p.face) * 0.5); s.gain(p); if (!team) s.ctrl = p;
  let t: Served | null = null, left = 0; for (let i = 0; i < 260 && !t?.met; i++) {
    if (!t) { Object.assign(q, spot); left = i; } else if (run && !team) { const press = left + Math.round((t.T - 0.5) * 60); eye.I.mx = end; eye.I.sprint = true; hold(eye.I, 'shoot', i >= press && i < press + 15); }
    if (team) { if (i === from) s.startKick(p, 'cross', low ? 0.2 : 0.7, 0, 0, q); } else hold(eye.I, 'lob', !t && i >= from && i < from + (low ? 4 : 20));
    const k = eye.step(); if (!t && k?.by === 'cross' && b.last === p) { t = { ...k, D, low, team, beside: 99, when: 0, met: false, dive: false, at: `${low ? 'alçak' : 'yüksek'} ${D} m, ${run ? 'koşana, ' : ''}${team ? 'bilgisayar' : 'kişi'}, tohum ${seed}` }; const g = s.ghost(); for (let j = 1; j < 240; j++) { s.fly(g, DT, false); const l = hyp(g.x - spot.x, g.z - spot.z); if (g.y < 2.5 && l < t.beside) { t.beside = l; t.when = j * DT; } } }
    else if (t) { t.met = b.owner === q || b.last === q; t.dive ||= q.state === 'kick' && q.clip.startsWith('diveheader'); if (s.phase !== 'play') break; }
  } return t;
}
{
  const all: Served[] = []; let seed = 1, asked = 0; for (const low of [true, false]) for (const D of ACROSS) for (const team of [0, 1] as const) for (let n = 0; n < SERVES; n++) { asked++; const t = serve(D, low, team, seed++); if (t) all.push(t); }
  const mid = (a: Served[], f: (t: Served) => number) => part(a.map(f), 0.5), who = (low: boolean, D: number, team: 0 | 1) => all.filter((t) => t.low === low && t.D === D && t.team === team), sorts = [true, false].flatMap((low) => ACROSS.map((D) => ({ low, D, a: [who(low, D, 0), who(low, D, 1)] })));
  console.log(`\n4. ORTALAR  (${all.length}/${asked} orta; kişi / bilgisayar. Yanında = adamın durduğu yere en çok ne kadar yaklaşır, varış = o ana kadar geçen süre)\n                 hız orta     ençok  |     varış s  | yanında m  |  tepe m  | bilgisayarın adamı topa değdi`);
  for (const { low, D, a } of sorts) { const two = (f: (a: Served[]) => number, d = 1) => a.map((v) => num(f(v), 5, d)).join(' /'); console.log(`${`${low ? 'alçak' : 'yüksek'} ${D} m`.padEnd(12)} ${two((v) => mid(v, (t) => t.pace))}  ${num(top(a.flat().map((t) => t.pace)), 5)}  | ${two((v) => mid(v, (t) => t.when), 2)} | ${two((v) => mid(v, (t) => t.beside))} | ${num(mid(a.flat(), (t) => t.peak), 6)}  | ${a[1].filter((t) => t.met).length}/${a[1].length}`); }
  check('her deneme bir orta olur', all.length === asked, `${all.length}/${asked}`); calm('orta', all, LIMIT.cross); const far = sorts.filter(({ a }) => mid(a.flat(), (t) => t.beside) > LIMIT.beside); check(`adamın en çok ${LIMIT.beside} m yanına iner`, !far.length, far.map(({ low, D }) => `${low ? 'alçak' : 'yüksek'} ${D} m`).join(', ') || 'her uzaklıkta');
  const short = all.filter((t) => t.low && t.D <= LIMIT.near), slow = most(short, (t) => t.when); check(`${LIMIT.near} metreye kadar alçak orta sert kalır: en geç ${LIMIT.soon} s`, slow.when <= LIMIT.soon, `en geç ${slow.when.toFixed(2)} s, ${slow.at}`); const gap = top(sorts.map(({ a }) => Math.abs(mid(a[0], (t) => t.pace) - mid(a[1], (t) => t.pace)))); check('kişi ve bilgisayar aynı hızda vurur', gap <= LIMIT.same, `en büyük fark ${gap.toFixed(2)} m/s`);
  const runs = [17, 22, 26, 30, 35, 40].flatMap((D) => ([0, 1] as const).map((team) => ({ D, team, a: Array.from({ length: SERVES }, () => serve(D, true, team, seed++, 7)).filter((t) => t !== null) }))), ran = runs.flatMap(({ a }) => a), flew = ran.filter((t) => t.dive);
  console.log(`  7 m/s ile içeri koşana alçak orta (değdi, uçtu, uçup değdi):  ${runs.map(({ D, team, a }) => `${D} m ${team ? 'bilgisayar' : 'kişi'} ${a.filter((t) => t.met).length}/${a.length}, ${a.filter((t) => t.dive).length}, ${a.filter((t) => t.dive && t.met).length}`).join('  |  ')}`);
  calm('koşana orta', ran, LIMIT.cross); const missed = runs.filter(({ a }) => a.filter((t) => t.met).length < SERVES * 0.9); /* from 40 m it hangs for a second and a half, and whoever sprinted straight on used to be past it by then: now he shortens his last steps (tools/longcross.ts) */ check('koşan adam topa yetişir: bilgisayar da dümdüz koşan kişi de her uzaklıkta', !missed.length, missed.map(({ D, team }) => `${D} m ${team ? 'bilgisayar' : 'kişi'}`).join(', ') || 'hepsi'); check('uçan ıska geçmez', flew.length > 0 && flew.filter((t) => t.met).length >= flew.length * 0.9, `${flew.filter((t) => t.met).length}/${flew.length}`);
}
console.log(`${bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'}, ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
