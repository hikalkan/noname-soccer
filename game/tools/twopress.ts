// node --experimental-transform-types tools/twopress.ts [matches per cell, 8] [root of another copy] [--csv]
// Two people on one side who press high together and attack together: does the computer still get out of its own half? One person with the same hands beside it, on KOLAY, ORTA and ZOR.
// They only have what people have: a keyboard (P1, or whoever plays alone) and a pad (P2), read by the game's own Seat, so a key means here what it means there. They see everything LAG steps late, look up every LOOK
// steps, hold their buttons for the times in HOLD give or take, misjudge a pass now and then, and sometimes do not look at all. Nothing in the match is touched.
// The seeds are the same in every cell and every time. With a second argument the same people play the game of another copy, to compare before and after: a cell with the same `iz` was played step by step the same.
// These are measurements without a limit. The exit code is 1 only when a match cannot be trusted: an error in it, a number that is none, no final whistle, two people with one man, somebody who has not taken part, or another result from the same seed.
import { existsSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import type { Act } from '../src/core/input.ts';
import type { Control } from '../src/game/control.ts';
import type { Sim as Match } from '../src/game/sim.ts';
import type { BtnName, Ev, Input, Pl, SetPiece } from '../src/game/types.ts';
import type { Level } from '../src/match.ts';

const WORDS = process.argv.slice(2).filter((w) => !w.startsWith('--')), GAMES = +(WORDS[0] ?? 8);
if (!Number.isInteger(GAMES) || GAMES < 1) throw Error(`maç sayısı 1 ya da daha büyük bir tam sayı olmalı: ${WORDS[0]}`);
const ROOT = !isMainThread ? new URL(workerData as string) : WORDS[1] ? pathToFileURL(resolve(WORDS[1]) + '/') : new URL('../', import.meta.url);
if (!existsSync(new URL('src/game/sim.ts', ROOT))) throw Error(`burada oyunun kaynağı yok: ${ROOT.href}`);
const load = (file: string) => import(new URL(`src/${file}`, ROOT).href);
const { Sim } = (await load('game/sim.ts')) as typeof import('../src/game/sim.ts'), { F } = (await load('game/field.ts')) as typeof import('../src/game/field.ts');
const { BTNS } = (await load('game/types.ts')) as typeof import('../src/game/types.ts'), { rules } = (await load('match.ts')) as typeof import('../src/match.ts');
const { Seat } = (await load('core/input.ts')) as typeof import('../src/core/input.ts'), { Rng } = (await load('core/math.ts')) as typeof import('../src/core/math.ts');

const DT = 1 / 60, HALF = 80, SEED = 4100, hyp = Math.hypot, clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
/** steps after which a match that is still on never ends, and seconds of joy after a goal */
const LIMIT = 60 * 900, PARTY = 0.6;

// ------------------------------------------------------------------ what they see
interface Seen { x: number; z: number; vx: number; vz: number; /** on the pitch and on his feet */ up: boolean }
/** One picture. Men go by their id: 0..10 are ours, 11 is the rival's keeper. `held` = the keeper who has it has it in his hands, `target` = whom the loose ball is meant for, `mine` = whom each person plays, `d` = the way we attack */
interface View { men: Seen[]; ball: { x: number; z: number; vx: number; vz: number }; owner: number; held: boolean; target: number; mine: number[]; d: number }
/** steps between something happening and somebody answering to it */
const LAG = 12;
class Film {
  private S: Match; private reel: View[] = [];
  constructor(S: Match) { this.S = S; }
  shoot() {
    const S = this.S, { x, z, vx, vz, owner, target } = S.ball;
    this.reel.push({
      men: S.ps.map((p) => ({ x: p.x, z: p.z, vx: p.vx, vz: p.vz, up: !p.off && p.state !== 'down' })), ball: { x, z, vx, vz },
      owner: owner?.id ?? -1, held: !!owner && S.inHands(owner), target: owner ? -1 : target?.id ?? -1, mine: S.people.all.map((c) => c.man.id), d: S.dir[0],
    });
    if (this.reel.length > LAG + 1) this.reel.shift();
  }
  /** what has got through to them by now */
  get past() { return this.reel[0]; }
}
/** how far up the pitch somebody may stand, metres from the middle: their last man but one, or the ball */
const offside = (v: View) => Math.max(0, v.ball.x * v.d, v.men.slice(11).filter((q) => q.up).map((q) => q.x * v.d).sort((a, b) => b - a)[1] ?? 0);

// ------------------------------------------------------------------ what they do
/** steps a button is held. `long` = a pass that is a through ball on a pad, `chase` = the challenge button held to hunt the man with the ball */
const HOLD = { tap: 6, firm: 12, through: 9, long: 18, close: 24, far: 30, cross: 22, first: 10, chase: 22 };
/** steps until the next look, how often he is somewhere else with his thoughts and for how long */
const LOOK = 6, DREAM = { OFTEN: 0.03, FOR: 20 };
/** steps between two buttons, and longer after a slide or another man */
const PAUSE = 22, SETTLE = 45;
/** share of presses with quite another length than he wanted, radians his arrow is off, and how far off he is about the worth of a pass (see `give`) */
const SLIP = 0.08, WOBBLE = 0.07, MISJUDGE = 0.3;
/** seconds a dead ball lies there before he plays it, seconds he runs ahead of a moving ball, and how often he goes to ground instead of putting a foot in */
const READY = 0.45, AHEAD = 0.25, SLIDES = 0.12;
/** buttons that go with an arrow: it stays where it is until the finger comes up */
const AIMED: readonly string[] = ['pass', 'through', 'shoot', 'lob'];

class Person {
  readonly c: Control; /** how often he has pressed a button */ presses = 0;
  private S: Match; private film: Film; private R: InstanceType<typeof Rng>; private seat = new Seat(); private map: [string, readonly Act[]][];
  private pad = { axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  private key: BtnName | '' = ''; private left = 0; private wait = 0; private eyes = 0; private mx = 0; private mz = 0; private sprint = false;
  /** of the two he is the one who goes straight at the ball */ private first = false;
  constructor(S: Match, seat: number, film: Film, seed: number) {
    this.S = S; this.c = S.people.all[seat]; this.film = film; this.R = new Rng(seed * 7 + seat + 1);
    this.seat.kb = !seat; this.seat.device = seat ? 'pad' : 'kb'; this.map = Object.entries((seat ? this.seat.padMap : this.seat.keyMap) as Record<string, readonly Act[]>);
  }

  /** one step of the match */
  step(): Input {
    const { phase } = this.S; this.wait--; this.eyes--; if (this.key && --this.left <= 0) this.key = '';
    if (phase !== 'play' && phase !== 'setpiece' && phase !== 'kickoff') { this.key = ''; this.mx = this.mz = this.eyes = 0; this.sprint = false; this.wait = PAUSE; }
    else if (this.eyes <= 0 && !AIMED.includes(this.key)) { this.eyes = LOOK + this.R.int(0, 3) + (this.R.chance(DREAM.OFTEN) ? DREAM.FOR : 0); this.decide(this.film.past); }
    return this.read();
  }
  /** the step has heard what was pressed and let go */
  used() { for (const k of BTNS) this.seat.I[k].pressed = this.seat.I[k].released = false; }

  // ---------------------------------------------------------------- fingers
  /** the key, or the button of the pad, with this meaning. On the pad the through ball has none */
  private at(a: Act) { return this.map.find(([, means]) => means.includes(a))?.[0]; }
  private read(): Input {
    const { seat, pad, c, mx, mz } = this, down: Act[] = []; if (this.key) down.push(this.at(this.key) ? this.key : 'pass'); if (this.sprint) down.push('sprint');
    if (seat.kb) {
      if (mx > 0.3) down.push('r'); if (mx < -0.3) down.push('l'); if (mz > 0.3) down.push('d'); if (mz < -0.3) down.push('u');
      seat.read(DT, new Set(down.map((a) => this.at(a)!)), new Set(), undefined, null, c.onBall);
    } else {
      const held = new Set(down.map((a) => +this.at(a)!)); pad.buttons.forEach((b, i) => { b.pressed = held.has(i); b.value = +b.pressed; }); pad.axes[0] = mx; pad.axes[1] = mz;
      seat.read(DT, new Set(), new Set(), pad as unknown as Gamepad, null, c.onBall);
    }
    return seat.I;
  }
  private get ready() { return !this.key && this.wait <= 0; }
  private press(k: BtnName, steps: number, pause = PAUSE) {
    const { R } = this, n = k === 'through' && !this.at(k) ? Math.max(steps, HOLD.long) : steps;
    this.key = k; this.left = Math.round(n * (R.chance(SLIP) ? R.range(0.5, 1.8) : R.range(0.85, 1.2))); this.wait = this.left + pause; this.presses++;
  }
  /** the arrows this way: one of eight on the keyboard, about right with a stick */
  private steer(x: number, z: number) {
    if (hyp(x, z) < 1e-6) { this.mx = this.mz = 0; return; }
    let a = Math.atan2(z, x) + this.R.gauss() * WOBBLE; if (this.seat.kb) a = Math.round(a / (Math.PI / 4)) * (Math.PI / 4); this.mx = Math.cos(a); this.mz = Math.sin(a);
  }
  private run(me: Seen, x: number, z: number, near = 0.8) { const l = hyp(x - me.x, z - me.z); this.sprint = l > 3; if (l < near) this.steer(0, 0); else this.steer(x - me.x, z - me.z); }

  // ---------------------------------------------------------------- head
  private decide(v: View) {
    const { S, c } = this, id = v.mine[c.seat], me = v.men[id], has = v.owner >= 0 ? v.owner : v.target; this.sprint = false;
    if (S.phase !== 'play') { if (S.set) this.restart(v, me, S.set); return; }
    if (S.pk) return;      // a penalty is on its way: the arrows stay as they were at the strike
    if (v.owner === id) this.attack(v, me, id); else if (has === id) this.receive(v, me); else if (has >= 0 && has < 11) this.support(v, me); else if (v.held) this.mark(v, me); else this.hunt(v, me);
  }

  /** at goal, for the corner that looks open: three times out of four that is the one the keeper is not in */
  private shoot(v: View, steps: number) { const open = v.men[11].z > 0 ? -1 : 1; this.steer(v.d, this.R.chance(0.75) ? open : -open); this.press('shoot', steps); }
  /** To a team-mate: a clear way, room around him, further up the pitch, and gladly to the other person. `must` = he wants to be rid of it and is content with less. False = there is nobody */
  private give(v: View, me: Seen, must: boolean): boolean {
    const { R, c } = this, { d } = v, line = offside(v), foes = v.men.slice(11).filter((q) => q.up), mate = c.mate ? v.mine[1 - c.seat] : -1; let best = must ? 2 : 4.2, to: Seen | null = null;
    for (let i = 1; i < 11; i++) {
      const q = v.men[i], dx = q.x - me.x, dz = q.z - me.z, D = hyp(dx, dz); if (q === me || !q.up || D < 5 || D > 28 || q.x * d > line + 0.5) continue; let lane = 9, room = 9;
      for (const e of foes) { const u = clamp(((e.x - me.x) * dx + (e.z - me.z) * dz) / (D * D), 0.1, 1); lane = Math.min(lane, hyp(e.x - me.x - dx * u, e.z - me.z - dz * u) / (0.6 + u)); room = Math.min(room, hyp(e.x - q.x, e.z - q.z)); }
      const worth = Math.min(lane, 2.4) + Math.min(room, 5) * 0.3 + dx * d * 0.07 + (i === mate ? 0.4 : 0) + R.gauss() * MISJUDGE; if (worth > best) { best = worth; to = q; }
    }
    if (!to) return false; const x = to.x + to.vx * 0.3 - me.x, z = to.z + to.vz * 0.3 - me.z; this.steer(x, z);
    if (x * d > 8 && to.vx * d > 1 && R.chance(0.45)) this.press('through', HOLD.through); else this.press('pass', hyp(x, z) > 16 ? HOLD.firm : HOLD.tap); return true;
  }

  /** the ball is at his feet: shot, cross, pass, or on towards the goal and round whoever stands there */
  private attack(v: View, me: Seen, id: number) {
    const { R } = this, { d } = v, out = F.HX - me.x * d, goal = hyp(out, me.z), eye = R.range(0.9, 1.1), foes = v.men.slice(11).filter((q) => q.up).map((q) => ({ q, l: hyp(q.x - me.x, q.z - me.z) })).sort((a, b) => a.l - b.l), near = (foes[0]?.l ?? 99) * eye;
    if (!id) { this.steer(d, 0); if (this.ready && R.chance(0.12) && !this.give(v, me, true)) this.press('lob', HOLD.cross); return; }      // the own keeper looks round first
    if (this.ready) {
      if (Math.abs(me.z) < 5 + out * 0.9 && (goal * eye < 15 || (goal * eye < 23 && near < 3.4))) { this.shoot(v, goal < 15 ? HOLD.close : HOLD.far); return; }
      if (out < 15 && Math.abs(me.z) > 12 && R.chance(0.6)) { this.steer(d * 0.2, -Math.sign(me.z)); this.press('lob', HOLD.cross); return; }
      if (this.give(v, me, near < 3.4)) return;
    }
    let z = (-me.z / goal) * (goal < 30 ? 1 : 0.2); const f = foes.find(({ q, l }) => l < 4.5 && (q.x - me.x) * d > -0.5)?.q;
    if (f) z += me.z > f.z ? 0.8 : -0.8; if (Math.abs(me.z) > F.HZ - 5) z = -Math.sign(me.z) * 0.5; this.steer((out / goal) * d, z); this.sprint = goal > 11;
  }
  /** a pass is on its way to him: the game takes him there, his arrows say where he goes with it. In front of goal he may strike it as it comes */
  private receive(v: View, me: Seen) {
    const out = F.HX - me.x * v.d, goal = hyp(out, me.z); if (this.ready && goal < 15 && hyp(v.ball.x - me.x, v.ball.z - me.z) < 8 && this.R.chance(0.3)) { this.shoot(v, HOLD.close); return; }
    this.steer(out * v.d, -me.z * (goal < 30 ? 1 : 0.2)); this.sprint = true;
  }
  /** the other one has it: forward on his own side of him, onside, and in front of goal to the far post */
  private support(v: View, me: Seen) {
    const { d, ball: b } = v, deep = b.x * d > 28, x = Math.min(b.x * d + 10, offside(v) - 1, F.HX - 7), z = deep ? (b.z > 0 ? -4 : 4) : clamp(b.z + (me.z > b.z ? 11 : -11), -26, 26); this.run(me, x * d, z);
  }
  /** The press. The nearer one goes straight at the ball; the other one comes from the goal side and closes the pincers once the first is there. Both reckon for themselves, so now and then both go, or neither */
  private hunt(v: View, me: Seen) {
    const { R, c } = this, { d, ball: b } = v, loose = v.owner < 0, x = b.x + b.vx * AHEAD, z = b.z + b.vz * AHEAD, far = hyp(x - me.x, z - me.z), mate = c.mate ? v.men[v.mine[1 - c.seat]] : null, his = mate ? hyp(x - mate.x, z - mate.z) : Infinity;
    this.first = far < his + (this.first ? 1 : -1); const gx = -d * F.HX - x, L = hyp(gx, z) || 1, gap = this.first ? (loose ? 0 : 0.4) : his < 3.5 ? 1 : 3.5; this.run(me, x + (gx / L) * gap, z - (z / L) * gap, 0.3); this.sprint = far > 1.5; if (!this.ready) return;
    if (loose) { if (far < 2.5 && Math.abs(b.x) > 34) this.shoot(v, HOLD.first); return; }      // in front of either goal: away with it, or in with it
    if (far < 2.2) { if (b.x * d > -32 && R.chance(SLIDES)) this.press('slide', HOLD.tap, SETTLE); else this.press('tackle', HOLD.tap); }
    else if (far < 5.5 && this.first) this.press('tackle', HOLD.chase);
    else if (far > 13) { const q = c.next; if (q && hyp(q.x - x, q.z - z) < far - 4) this.press('change', HOLD.tap, SETTLE); }      // somebody else has the mark and is clearly nearer
  }
  /** their keeper has it in his hands, or they have a restart: each person takes another one of the men it may go to, on the side of the ball */
  private mark(v: View, me: Seen) {
    const b = v.ball, q = v.men.slice(12).filter((m) => m.up).map((m) => ({ m, l: hyp(m.x - b.x, m.z - b.z) })).filter(({ l }) => l > 3).sort((a, c) => a.l - c.l)[this.c.seat]; if (!q) { this.steer(0, 0); return; }
    this.run(me, q.m.x + ((b.x - q.m.x) / q.l) * 1.5, q.m.z + ((b.z - q.m.z) / q.l) * 1.5);
  }
  /** the ball is dead: nothing moves fast, so here he goes by what is there now */
  private restart(v: View, me: Seen, set: SetPiece) {
    const { S, c } = this, p = c.man, d = S.dir[0], own = set.taker === p, inward = p.z > 0 ? -1 : 1, now = own && this.ready && set.ready && S.phaseT > READY && !p.kick;
    if (set.kind === 'penalty') { const way = (Math.round(S.now - S.phaseT) % 3) - 1 /* another side every time, and the same one until it is struck */; this.steer(0, own ? (now ? way : 0) : set.team && S.phaseT > 0.6 ? way : 0); if (now) this.press('shoot', HOLD.far); return; }
    if (!own) { if (set.team) this.mark(v, me); else this.support(v, me); return; }
    if (!now) this.steer(d, 0); else if (set.kind === 'corner') { this.steer(d * 0.1, inward); this.press('lob', HOLD.cross); } else if (set.kind === 'freekick' && !set.indirect && hyp(S.goalX(0) - p.x, p.z) < 29) this.shoot(v, HOLD.far);
    else if (!this.give(v, me, true)) { this.steer(d, Math.abs(p.z) > 8 ? inward : 0); this.press('pass', HOLD.tap); }
  }
}

// ------------------------------------------------------------------ what is measured
/** everything that is counted in a match, and what it is called in the csv. Pairs are ours and the rival's, or P1 and P2; `_sn` = seconds */
const COLUMNS = {
  gol: ['gol_biz', 'gol_rakip'], sut: ['sut_biz', 'sut_rakip'], isabet: ['isabet_biz', 'isabet_rakip'], top: ['top_biz_sn', 'top_rakip_sn'], pas: ['pas_biz', 'pas_rakip'], pasOk: ['pas_tamam_biz', 'pas_tamam_rakip'],
  /** in the last third: seconds with the ball, and balls played to somebody from there */ uc: ['uc_top_biz_sn', 'uc_top_rakip_sn'], ucPas: ['uc_pas_biz', 'uc_pas_rakip'],
  /** times somebody has got the ball, or struck it, in the area of the others; once until it is out of there or lost */ ceza: ['ceza_biz', 'ceza_rakip'],
  /** The rival has it in his own half: how often, and what has become of it. What is missing ended with a whistle or a ball that stayed his */ geriden: ['geriden', 'geriden_cikti', 'geriden_kaybetti'],
  /** the same for those of them in which two of ours were on the man with the ball at once; how many he lost before the middle of the pitch, and in how many the two were the two people */ baski: ['baski', 'baski_cikti', 'baski_kaybetti', 'baski_geride_kaybetti', 'baski_iki_insan'],
  /** seconds he has it in his own half, and those with everybody who plays within CLOSE metres of it */ geride: ['geride_sn', 'geride_yakin_sn'],
  /** seconds each person has had the ball, and buttons he has pressed */ kisi: ['p1_top_sn', 'p2_top_sn'], basis: ['p1_basis', 'p2_basis'],
} as const;
type Key = keyof typeof COLUMNS; type Counts = Record<Key, number[]>;
const zero = () => Object.fromEntries(Object.entries(COLUMNS).map(([k, names]) => [k, names.map(() => 0)])) as Counts;
const THIRD = F.HX / 3, CLOSE = 10;
/** Two on the man with the ball: no further away than NEAR and coming at him with SPEED, m/s, or at him already (AT). HELD = seconds after which a ball is somebody's and not only on its way past him, OVER = so far beyond the middle he is out, metres */
const PRESS = { NEAR: 7, SPEED: 1.5, AT: 3, HELD: 0.25, OVER: 2 };
const PLAYED: readonly string[] = ['pass', 'through', 'lob', 'cross'];
const presses = (p: Pl, o: Pl) => { const dx = o.x - p.x, dz = o.z - p.z, l = hyp(dx, dz) || 1; return p.idx > 0 && !p.off && p.state !== 'down' && (l < PRESS.AT || (l < PRESS.NEAR && ((p.vx - o.vx) * dx + (p.vz - o.vz) * dz) / l > PRESS.SPEED)); };

class Watch {
  readonly n = zero(); /** a number that is another one as soon as one step goes another way */ iz = 2166136261;
  private S: Match; /** the ball is in the area and with those who attack it */ private inside = false; /** the rival is on his way out of his own half */ private build: { pressed: boolean; both: boolean } | null = null;
  constructor(S: Match) { this.S = S; }
  /** after every step */
  look(E: readonly Ev[]) {
    const { S, n } = this, b = S.ball, o = b.owner, C = S.people.all, up = (p: Pl) => p.x * S.dir[p.team]; let all = b.x + b.y + b.z + b.vx + b.vy + b.vz, at: Pl | null = o; for (const p of S.ps) all += p.x + p.z + p.vx + p.vz + p.face;
    if (!Number.isFinite(all)) throw Error('sonlu olmayan sayı'); if (new Set(C.map((c) => c.man)).size < C.length) throw Error('iki kişi aynı futbolcuda'); if (C.some((c) => c.man.team)) throw Error('bir kişi rakibin adamında');
    this.iz = Math.imul(this.iz ^ Math.round(all * 1e6), 16777619) >>> 0;
    for (const e of E) if (e.e === 'kick') { at ??= e.p; if (PLAYED.includes(e.kind) && up(e.p) > THIRD) n.ucPas[e.p.team]++; }
    if (S.phase === 'play' && o) {
      const who = S.who(o); if (who) n.kisi[who.seat] += DT; if (up(o) > THIRD) n.uc[o.team] += DT;
      if (o.team && up(o) < 0) { n.geride[0] += DT; if (C.every(({ man }) => hyp(man.x - b.x, man.z - b.z) < CLOSE)) n.geride[1] += DT; }
    }
    if (S.phase !== 'play' || Math.abs(b.x) < F.HX - F.BOXX || Math.abs(b.z) > F.BOXZ) this.inside = false; else if (at) { const there = at.idx > 0 && up(at) > 0; if (there && !this.inside) n.ceza[at.team]++; this.inside = there; }
    this.follow(o);
  }
  /** from the moment the rival has it in his own half until he is out of it, has lost it, or the whistle goes */
  private follow(o: Pl | null) {
    const { S, n } = this, C = S.people.all;
    if (S.phase !== 'play') { if (S.phase === 'goal' ? S.lastGoal === 0 : S.phase === 'dead' && S.set?.team === 0) this.ends(false); this.build = null; return; }
    if (!o || o.ownT < PRESS.HELD) return; if (!o.team) { this.ends(false); return; } const up = o.x * S.dir[1]; if (up > PRESS.OVER) { this.ends(true); return; } if (up > 0) return;
    if (!this.build) { this.build = { pressed: false, both: false }; n.geriden[0]++; } if (!o.idx) return; const q = this.build, on = S.ps.filter((p) => !p.team && presses(p, o)); if (on.length < 2) return;
    if (!q.pressed) { q.pressed = true; n.baski[0]++; } if (!q.both && C.length > 1 && C.every((c) => on.includes(c.man))) { q.both = true; n.baski[4]++; }
  }
  private ends(out: boolean) {
    const { S, n, build: q } = this; this.build = null; if (!q) return; const i = out ? 1 : 2; n.geriden[i]++; if (!q.pressed) return; n.baski[i]++; if (!out && S.ball.x * S.dir[1] < 0) n.baski[3]++;
  }
  /** the final whistle */
  close(hands: readonly Person[]) { const { S, n } = this, { stats: s } = S; for (const t of [0, 1]) { n.gol[t] = S.score[t]; n.sut[t] = s.shots[t]; n.isabet[t] = s.on[t]; n.top[t] = s.poss[t]; n.pas[t] = s.pass[t]; n.pasOk[t] = s.passOk[t]; } hands.forEach((h, i) => { n.basis[i] = h.presses; }); }
}

// ------------------------------------------------------------------ matches
const PEOPLE = { coop: 'iki kişi', single: 'tek kişi' } as const, LEVELS = ['KOLAY', 'ORTA', 'ZOR'] as const;
interface Job { level: Level; people: keyof typeof PEOPLE; seed: number }
interface Row extends Job { n: Counts; iz: number; /** why this match does not count, '' = it does */ error: string }
/** By the rules of the game itself (match.ts): its difficulty, its seats, and all of its styles in turn, every one of them once in every half. A draw stands */
function play(job: Job): Row {
  const S = new Sim({ ...rules({ cup: false, home: 0, away: 1, people: job.people, half: HALF, sky: 0, time: 'night', draw: 'draw', level: job.level, d: 0 }), seed: job.seed, human: true }), film = new Film(S), hands = S.people.all.map((_, i) => new Person(S, i, film, job.seed)), W = new Watch(S); let error = '';
  try {
    for (S.setPhase('kickoff'); S.phase !== 'full'; ) {
      if (S.tick > LIMIT) throw Error('maç bitmiyor');
      film.shoot(); S.step(DT, hands.map((h) => h.step())); for (const h of hands) h.used(); W.look(S.events.splice(0));
      if (S.phase === 'goal' && S.phaseT > PARTY) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
    }
    W.close(hands); hands.forEach((h, i) => { if (!h.presses || !W.n.kisi[i]) throw Error(`P${i + 1} maça katılmadı`); });
  } catch (e) { error = `${String((e as Error)?.stack ?? e).split('\n').slice(0, 2).join(' ').replace(/\s+/g, ' ')} (adım ${S.tick}, ${S.phase}, ${S.score.join('-')})`; }
  return { ...job, n: W.n, iz: W.iz, error };
}

// ------------------------------------------------------------------ results
const pc = (a: number, b: number) => (b ? `%${Math.round((100 * a) / b)}` : '-');
function tell(name: string, rows: readonly Row[]) {
  if (!rows.length) { console.log(`\n${name}: sayılacak maç yok`); return; }
  const N = rows.length, sum = (k: Key, i: number) => rows.reduce((a, r) => a + r.n[k][i], 0), per = (k: Key, i: number, f = 1) => (sum(k, i) / N).toFixed(f), duo = (k: Key, f = 1) => `${per(k, 0, f)}-${per(k, 1, f)}`, count = (f: (r: Row) => boolean) => rows.filter(f).length;
  const margin = rows.map((r) => r.n.gol[0] - r.n.gol[1]), mean = margin.reduce((a, x) => a + x, 0) / N, sure = N > 1 ? Math.sqrt(margin.reduce((a, x) => a + (x - mean) ** 2, 0) / (N - 1) / N).toFixed(1) : '?', iz = rows.reduce((a, r) => Math.imul(a ^ r.iz, 16777619) >>> 0, 7).toString(16).padStart(8, '0');
  console.log(`\n${name}   ${N} maç, G-B-M ${count((r) => r.n.gol[0] > r.n.gol[1])}-${count((r) => r.n.gol[0] === r.n.gol[1])}-${count((r) => r.n.gol[0] < r.n.gol[1])}   iz ${iz}`);
  console.log(`  gol ${duo('gol', 2)}, fark ${mean.toFixed(1)} ± ${sure}   şut ${duo('sut')}, isabetli ${duo('isabet')}   rakibin hiç şut atmadığı maç ${count((r) => !r.n.sut[1])}/${N}`);
  console.log(`  topa sahip ${pc(sum('top', 0), sum('top', 0) + sum('top', 1))}   pas isabeti ${pc(sum('pasOk', 0), sum('pas', 0))} - ${pc(sum('pasOk', 1), sum('pas', 1))} (${duo('pas')} pas)   son üçte birde ${duo('uc')} s top, ${duo('ucPas')} pas   ceza alanında top ${duo('ceza')} kez`);
  console.log(`  rakip geriden: ${per('geriden', 0)} hücum, karşı yarıya ${pc(sum('geriden', 1), sum('geriden', 0))}, kayıp ${pc(sum('geriden', 2), sum('geriden', 0))}   üstünde iki adam varken: ${per('baski', 0)}${rows[0].people === 'coop' ? ` (ikisi de insan ${per('baski', 4)})` : ''}, çıktı ${pc(sum('baski', 1), sum('baski', 0))}, kaybetti ${pc(sum('baski', 2), sum('baski', 0))}, kendi yarısında ${pc(sum('baski', 3), sum('baski', 0))}`);
  const all = (k: Key, f: number) => Array.from({ length: rows[0].people === 'coop' ? 2 : 1 }, (_, i) => `P${i + 1} ${per(k, i, f)}`).join(', '); console.log(`  kişiler: topla ${all('kisi', 1)} s   düğme ${all('basis', 0)}   rakip geride topu tutarken ${rows[0].people === 'coop' ? 'ikisi birden' : 'kişi'} ${CLOSE} m içinde ${pc(sum('geride', 1), sum('geride', 0))}`);
}

if (!isMainThread) parentPort!.on('message', (job: Job) => parentPort!.postMessage(play(job)));
else {
  const T0 = Date.now(), cells = ([0, 1, 2] as const).flatMap((level) => (['coop', 'single'] as const).map((people) => ({ level, people }))), jobs: Job[] = cells.flatMap((c) => Array.from({ length: GAMES }, (_, i) => ({ ...c, seed: SEED + i }))), rows: Row[] = []; let next = 0;
  jobs.push({ ...jobs[0] });      // the first match once more, by a worker that has played others in between
  await Promise.all(Array.from({ length: Math.max(1, Math.min(4, jobs.length, availableParallelism() - 2)) }, () => new Promise<void>((done, fail) => {
    const w = new Worker(new URL(import.meta.url), { workerData: ROOT.href }); let i = 0; const go = () => { if (next >= jobs.length) { done(); void w.terminate(); } else w.postMessage(jobs[(i = next++)]); };
    w.on('error', fail); w.on('exit', (code) => fail(Error(`işçi yanıt vermeden kapandı: ${code}`))); w.on('message', (r: Row) => { rows[i] = r; go(); }); go();
  })));
  const again = rows.pop()!, same = JSON.stringify(again) === JSON.stringify(rows[0]), name = (r: Pick<Job, 'level' | 'people'>) => `${LEVELS[r.level]}, ${PEOPLE[r.people]}`, wrong = rows.filter((r) => r.error);
  console.log(`${ROOT.href}\n${HALF} saniyelik iki devre, tohum ${SEED}-${SEED + GAMES - 1}. Sayılar maç başına, önce biz sonra rakip`); for (const c of cells) tell(name(c), rows.filter((r) => r.level === c.level && r.people === c.people && !r.error));
  if (process.argv.includes('--csv')) { console.log(`\nzorluk,kisi,tohum,iz,${Object.values(COLUMNS).flat().join()},hata`); for (const r of rows) console.log([LEVELS[r.level], r.people === 'coop' ? 2 : 1, r.seed, r.iz.toString(16), ...(Object.keys(COLUMNS) as Key[]).flatMap((k) => r.n[k]).map((x) => +x.toFixed(2)), JSON.stringify(r.error)].join()); }
  console.log(''); for (const r of wrong) console.log(`HATA ${name(r)}, tohum ${r.seed}: ${r.error}`); if (!same) console.log(`HATA aynı tohum başka maç verdi: ${name(again)}, tohum ${again.seed}`);
  console.log(`${wrong.length || !same ? 'ÖLÇÜM GÜVENİLİR DEĞİL' : `${rows.length} maç eksiksiz, aynı tohum aynı maç`}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); if (wrong.length || !same) process.exitCode = 1;
}
