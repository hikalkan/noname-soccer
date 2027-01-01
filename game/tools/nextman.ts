// node tools/nextman.ts - is the man the change button promises, and the one the game gives by itself, the one who can really stop the attack? The rule from before against the one from now.
// First by hand: moments in which the nearest man is the wrong one. Then out of whole matches: such a moment is copied, somebody plays on with the man of the one rule and with the man of the other, and what comes of it is counted.
// At last whole matches from beginning to end with either rule: how often men go to and fro, how long a press takes, and what buttons do that were meant for the man before
import { Control } from '../src/game/control.ts';      // before sim.ts and for real, see handoff.ts
import { Rng } from '../src/core/math.ts';
import { chase, read } from '../src/game/ai.ts';
import { look, xg } from '../src/game/chance.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, LEVELS = [0.45, 0.76, 0.95], began = performance.now(); let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t), tell = (t: string) => console.log(`    bilgi: ${t}`);
const part = (a: number, n: number) => a / (n || 1), pc = (a: number, n: number) => `%${(part(a, n) * 100).toFixed(1)}`, mean = (v: readonly number[]) => part(v.reduce((a, x) => a + x, 0), v.length);
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
/** what the game does around the simulation: everybody back after a goal, on after the break */
const usher = (s: Sim) => { if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); };
const match = (seed: number, seats: readonly Side[] = [0]) => { const s = new Sim({ half: 60, difficulty: LEVELS[seed % 3], seed, human: true, draw: true, style: STYLES[seed % 5], seats }, [0.8, 0.82]); s.setPhase('kickoff'); return s; };

// ------------------------------------------------------------------ the rule from before
/** what of a person's control the old rule decides, private there and only replaced here */
interface Inside {
  S: Sim; team: 0 | 1; man: Pl; mate: Inside | null; auto: boolean; shown: Pl | null; since: number; switchCd: number; picked: number; given: number; left: Pl | null; buf: Control['buf']; charging: Control['charging']; charge: number;
  use(p: Pl): number; spare(blind?: boolean): Pl | null; relief(p: Pl): Pl | null; grip(q: Pl): number; taken(q: Pl): boolean; vacated(q: Pl | null): boolean;
}
/** This person chooses as before: whoever is nearest to the ball or first on the way of a loose one, the game by itself always the nearest one, whether he has the mark or not, and what was pressed for the man before goes on for the next one */
function before(c: Control) {
  const x = c as unknown as Inside, step = c.step, S = x.S, b = S.ball; let odd = false;
  x.use = (p) => (b.owner ? chase(S, p) : S.etaBall(p) * 7 + hyp(b.x - p.x, b.z - p.z) * 0.1); x.grip = (q) => (S.now - x.since < 0.18 || hyp(b.x + S.dir[x.team] * F.HX, b.z) < 25 || (b.owner && (q.x - b.x) * S.dir[x.team] > 1) ? 1 : 3); Object.defineProperty(x, 'unseen', { get: () => S.now - x.picked < 0.2 });
  x.spare = (blind = false) => {
    let q: Pl | null = null, best = Infinity, kept = Infinity; for (const p of S.mates(x.team)) { if (p === x.man || !p.idx || p.state !== 'move' || x.taken(p) || (blind && x.vacated(p))) continue; const u = x.use(p); if (u < best) { best = u; q = p; } if (p === x.shown) kept = u; }
    return x.shown && kept < best + Math.min(x.grip(x.shown), best / 2) ? x.shown : q;
  };
  x.relief = (p) => {
    const t = x.team, m = x.mate, i = S.inter[t], out = !p.idx || p.state === 'down'; let q = !b.owner && i?.idx ? i : S.nearest(t, b.x, b.z, 1), more = 0;
    if (m) { if (p.idx && p.state === 'move' && hyp(b.x - p.x, b.z - p.z) < 3) return null; const on = m.man === q; if (on) { q = S.nearest(t, b.x, b.z, 1, c); more = 9; } if (x.vacated(q)) return null; if (!on && m.auto && m.switchCd <= 0 && !out && x.use(m.man) > x.use(p)) return null; }
    const go = q !== p && q.idx > 0 && (out || (b.owner ? chase(S, p) > chase(S, q) + 3.4 + more : S.etaBall(p) > S.etaBall(q) + 0.35 + more / 8)); odd = go && q !== x.shown; return go ? q : null;
  };
  c.step = (dt, I) => { const { buf, charging, charge, given } = x; odd = false; step.call(c, dt, I); if (odd) x.given = given; if (x.picked === S.now && !x.buf && !x.charging) Object.assign(x, { buf, charging, charge }); };
}

// ------------------------------------------------------------------ the same moment twice
/** the whole match as it is now, on its own from here on */
const copy = <T>(root: T): T => {
  const seen = new Map<object, unknown>(), go = (v: any): any => {
    if (typeof v !== 'object' || v === null) return v; const had = seen.get(v); if (had) return had; if (ArrayBuffer.isView(v)) { const c = (v as Float64Array).slice(); seen.set(v, c); return c; }
    if (v instanceof Map) { const c = new Map(); seen.set(v, c); for (const [k, w] of v) c.set(go(k), go(w)); return c; }
    const c: any = Array.isArray(v) ? [] : Object.create(Object.getPrototypeOf(v)); seen.set(v, c); for (const k of Object.keys(v)) c[k] = go(v[k]); return c;
  }; return go(root);
};
/** Somebody who defends: with the arrows to where the ball will be, on the goal side of whoever has it, and D down when he is there, which is challenge and shot in one. n = steps since he can see his man */
const defend = (s: Sim, c: Control, I: Input, n: number) => {
  const p = c.man, b = s.ball, o = b.owner, gx = -s.dir[c.team] * F.HX, D = hyp(b.x - p.x, b.z - p.z), T = Math.min(1, D / 9), x0 = b.x + (o ?? b).vx * T, z0 = b.z + (o ?? b).vz * T, l = hyp(gx - x0, z0) || 1, off = o ? Math.min(1.4, D * 0.4) : 0, x = x0 + ((gx - x0) / l) * off - p.x, z = z0 - (z0 / l) * off - p.z, m = hyp(x, z) || 1, foot = o?.team !== c.team && D < 3 && n % 40 < 34;
  I.mx = x / m; I.mz = z / m; I.sprint = D > 2.5; for (const k of BTNS) hold(I, k, foot && (k === 'tackle' || k === 'shoot'));
};
/** level with his man or behind him nobody stops anybody: is he on the goal side of the ball, and near enough? */
const infront = (s: Sim, p: Pl, far: number) => { const b = s.ball, gx = -s.dir[p.team] * F.HX, L = hyp(gx - b.x, b.z) || 1; return hyp(b.x - p.x, b.z - p.z) < far && ((p.x - b.x) * (gx - b.x) - (p.z - b.z) * b.z) / L > 0.3; };
/** won = his side has the ball back, mine = and it was his man; near and front = seconds until he is at the man with the ball, and on the goal side of him, or has the ball himself; xg = what they had until then */
interface End { won: boolean; mine: boolean; near: number; front: number; xg: number; goal: boolean; foul: boolean }
/** seconds the moment is played on, and steps until he has seen his new man */
const SECS = 3.2, EYE = 9, STRIKES = ['shot', 'volley', 'header', 'bicycle', 'chip'];
/** he has pressed just now and plays the man with this number from here on */
function trial(from: Sim, id: number): End {
  const s = copy(from), c = s.me, q = s.ps[id], b = s.ball, I = newInput(), r: End = { won: false, mine: false, near: SECS, front: SECS, xg: 0, goal: false, foul: false }; c.auto = false; s.people.take(c, q); s.events.length = 0;
  for (let n = 0; n < SECS * 60; n++) {
    if (n >= EYE) defend(s, c, I, n); s.step(DT, I); const o = b.owner, t = n / 60;
    for (const e of s.events.splice(0)) { if (e.e === 'kick' && e.p.team && b.shot && STRIKES.includes(e.kind)) r.xg += xg(look(s, e.p)); if (e.e === 'foul' && !e.by.team) r.foul = true; if (e.e === 'goal' && e.team) r.goal = true; if ((e.e === 'steal' || e.e === 'block') && e.p === q) r.mine = true; }
    if (o?.team === 0) { r.won = true; if (o === q) { r.mine = true; r.near = Math.min(r.near, t); r.front = Math.min(r.front, t); } break; } if (s.phase !== 'play') { r.won = s.phase === 'dead' && s.set?.team === 0; break; }
    if (o) { if (hyp(b.x - q.x, b.z - q.z) < 2) r.near = Math.min(r.near, t); if (infront(s, q, 4)) r.front = Math.min(r.front, t); }
  }
  return r;
}
/** what came of them, side by side */
const sums = (E: readonly End[]) => ({ n: E.length, won: E.filter((e) => e.won).length, mine: E.filter((e) => e.mine).length, near: mean(E.map((e) => e.near)), front: mean(E.map((e) => e.front)), xg: mean(E.map((e) => e.xg)), goals: E.filter((e) => e.goal).length, fouls: E.filter((e) => e.foul).length });
const say = (r: ReturnType<typeof sums>) => `top geri ${pc(r.won, r.n)}, kendi adamıyla ${pc(r.mine, r.n)}, yanına ${r.near.toFixed(2)} s, önüne ${r.front.toFixed(2)} s, xG ${r.xg.toFixed(3)}, ${r.goals} gol, ${r.fouls} faul`;

// ------------------------------------------------------------------
head('1. EN YAKIN ADAMIN YANLIŞ OLDUĞU ANLAR');
{
  type Man = [x: number, z: number, vx: number, vz: number];
  /** Our goal is on the left. `lure` = the man who only looks right, `right` = the one who can do it, `foe` = the rival who has the ball or is about to get it; `ball` = it is loose and goes its way, `parried` = off our own keeper */
  interface Scene { name: string; foe: Man; lure: Man; right: Man; ball?: Man; parried?: boolean }
  const SCENES: Scene[] = [
    { name: 'son adamlardan biri ters yöne koşuyor', foe: [-8, 0, -7, 0], lure: [-11, 3.5, 7.5, 1], right: [-19, -3, 0, 0] },
    { name: 'kontra: biri topun peşinde, biri önünde', foe: [4, 5, -8, 0], lure: [6.5, 6, -7.5, 0], right: [-9, 2, -2, 0] },
    { name: 'topla yan yana koşan iki savunmacı', foe: [-4, 0, -7.5, 0], lure: [-4.4, -5, -4, 0], right: [-12, 5, -7, 0] },
    { name: 'rakibin pası: biri alıcıyı bekliyor, biri topun yolunda', foe: [-14, 8, -4, 0], lure: [-22, 5, 0, 0], right: [-7, 9, -5, 0], ball: [8, -4, -17, 9.2] },
    { name: 'araya girilecek pas: biri alıcının yanında, biri pasın yanı başında', foe: [-14, 8, -4, 0], lure: [-17, 10, 0, 0], right: [-5, 6.5, 0, 0], ball: [8, -4, -17, 9.2] },
    { name: 'kaleciden seken top: biri kaleye dalmış, biri topa bakıyor', foe: [-29, 11, -3, 0], lure: [-43, 4, -7.5, -2], right: [-38, 13, 0, -1], ball: [-42.5, 5, 7, 4], parried: true },
  ];
  /** everybody else is far upfield, his own man as well: he has just lost the ball there */
  const build = (k: Scene, i: number) => {
    const s = new Sim({ half: 600, difficulty: LEVELS[i % 3], seed: 50 + i, human: true }, [0.8, 0.82]), R = new Rng(i * 31 + 7), b = s.ball, put = (p: Pl, [x, z, vx, vz]: Man, loose = 0.5) => { Object.assign(p, { x: x + R.range(-loose, loose), z: z + R.range(-loose, loose), vx, vz }); p.face = hyp(vx, vz) > 0.5 ? Math.atan2(vx, vz) : Math.PI / 2; };
    s.dir = [1, -1]; s.set = null; s.phase = 'play'; for (const p of s.ps) if (p.idx) put(p, [24 + (p.idx % 5) * 4, (p.idx - 5) * 5.5, 0, 0]); s.gk(0).x = -48; s.gk(1).x = 48; const foe = s.ps[20], lure = s.ps[4], right = s.ps[3]; put(foe, k.foe); put(lure, k.lure); put(right, k.right);
    if (k.ball) { s.putBall(k.ball[0], k.ball[1]); Object.assign(b, { vx: k.ball[2], vz: k.ball[3], lastTeam: k.parried ? 0 : 1, last: k.parried ? s.gk(0) : s.ps[19], target: k.parried ? null : foe }); foe.tx = foe.x; foe.tz = foe.z; s.sinceKick = 0.3; } else { s.putBall(foe.x - 0.6, foe.z); s.gain(foe); b.vx = foe.vx; }
    s.me.man = s.ps[9]; read(s); return { s, lure, right };
  };
  for (const k of SCENES) {
    const N = 60, other: End[] = [], best: End[] = []; let hit = 0, lured = 0; for (let i = 0; i < N; i++) {
      const A = build(k, i), B = build(k, i); before(B.s.me); A.s.me.promise(); B.s.me.promise(); const q = A.s.me.next!, o = B.s.me.next!; if (q === A.right) hit++; if (o === B.lure) lured++; best.push(trial(A.s, A.right.id)); other.push(trial(A.s, A.lure.id));
    }
    const a = sums(other), b = sums(best); check(`${k.name}: işaret yetişecek olanda`, hit >= N * 0.9 && b.front <= a.front, `${hit}/${N}, eskiden ${lured} kez ötekinde`); tell(`ötekiyle   ${say(a)}`); tell(`onunla     ${say(b)}`);
  }
}

// ------------------------------------------------------------------
/** Somebody at the buttons who also attacks, so that there is a match around it */
class Hand {
  I = newInput(); private R: Rng; private key: BtnName | '' = ''; private left = 0; private wait = 40;
  constructor(seed: number) { this.R = new Rng(seed); }
  /** n = steps since he can see his man: below 0 his fingers still do what they did for the one before */
  step(s: Sim, c: Control, n: number): Input {
    const { I, R } = this, p = c.man, b = s.ball, gx = s.goalX(c.team), own = b.owner === p, set = s.set?.taker === p, press = (k: BtnName, n: number) => { this.key = k; this.left = n; this.wait = n + 12; }; if (n < 0) { for (const k of BTNS) hold(I, k, k !== 'change' && I[k].down); return I; }
    if (s.phase === 'play' && !s.pk && b.owner?.team !== c.team && b.target?.team !== c.team) { this.key = ''; defend(s, c, I, n); return I; }
    let x = own || set ? gx - Math.sign(gx) * 5 - p.x : b.x + b.vx * 0.25 - p.x, z = own || set ? -p.z * 0.3 : b.z + b.vz * 0.25 - p.z; I.sprint = Math.sin(s.now * 0.9 + p.id) > -0.4; this.wait--;
    if (s.pk && s.phase !== 'play') { x = 0; z = Math.sin(s.now * 3 + p.id); if (s.pk.taker === p && !this.key && this.wait < 0 && s.phaseT > 0.7) press('shoot', 31); }
    else if (!this.key && this.wait < 0) { if (set && s.phase !== 'play') press(s.set!.kind === 'corner' ? 'lob' : 'pass', R.int(4, 30)); else if (own && hyp(gx - p.x, p.z) < 23) press('shoot', R.int(14, 40)); else if (own && R.chance(0.04)) press(R.pick(['pass', 'pass', 'through', 'lob']), R.int(4, 30)); }
    const m = Math.max(1, hyp(x, z)); I.mx = x / m; I.mz = z / m; if (--this.left < 0) this.key = ''; for (const k of BTNS) hold(I, k, this.key === k); return I;
  }
}
/** his own man is out of it: far from the ball or behind it. Then somebody presses */
const beaten = (s: Sim, p: Pl) => hyp(s.ball.x - p.x, s.ball.z - p.z) > 6 || (p.x - s.ball.x) * s.dir[p.team] > 1;

head('2. GERÇEK MAÇLARDAN ANLAR, İKİ KURALIN ADAMIYLA DA OYNANIR');
{
  interface Moment { kind: 'süren' | 'pas' | 'boşta'; behind: boolean; away: boolean; level: number; was: End; now: End }
  const L: Moment[] = []; let asked = 0; for (let g = 0; g < 48; g++) {
    const s = match(4300 + g), c = s.me, hand = new Hand(g * 7 + 1), b = s.ball, ghost = new Control(s), d = s.dir; before(ghost); ghost.man = c.man; let next = 90;      // the ghost only looks on: whom would the button have promised before, in the very same steps?
    for (let n = 0; n < 60 * 300 && s.phase !== 'full'; n++) {
      const o = b.owner, now = c.next, old = ghost.next, theirs = s.phase === 'play' && !s.pk && (o ? o.team === 1 && o.idx > 0 : !b.shot && (b.lastTeam === 1 || s.rescue.side === 0));
      if (n >= next && theirs && now && old && beaten(s, c.man)) {
        asked++; next = n + 75; const dx = b.x - old.x, dz = b.z - old.z; if (now !== old) L.push({ kind: o ? 'süren' : b.target?.team === 1 ? 'pas' : 'boşta', behind: dx * d[0] < -1, away: (old.vx * dx + old.vz * dz) / (hyp(dx, dz) || 1) < -2, level: s.cfg.difficulty, was: trial(s, old.id), now: trial(s, now.id) });
      }
      s.step(DT, hand.step(s, c, n)); s.events.length = 0; usher(s); ghost.man = c.man; ghost.promise();
    }
  }
  const pair = (f: (m: Moment) => boolean = () => true) => { const M = L.filter(f); return [sums(M.map((m) => m.was)), sums(M.map((m) => m.now))] as const; }, [a, b] = pair(); tell(`basılacak ${asked} anın ${L.length} kadarında iki kural başka adam verir`); tell(`önce   ${say(a)}`); tell(`sonra  ${say(b)}`);
  for (const [name, f] of [['rakip topu sürerken', (m: Moment) => m.kind === 'süren'], ['rakibin pasında', (m: Moment) => m.kind === 'pas'], ['başka boş topta', (m: Moment) => m.kind === 'boşta'], ['eski adam topun arkasındayken', (m: Moment) => m.behind], ['eski adam ters koşarken', (m: Moment) => m.away]] as const) { const [x, y] = pair(f); tell(`${name}, ${x.n} an: top geri ${pc(x.won, x.n)} → ${pc(y.won, y.n)}, kendi adamıyla ${pc(x.mine, x.n)} → ${pc(y.mine, y.n)}, önüne ${x.front.toFixed(2)} → ${y.front.toFixed(2)} s`); }
  check('seçilen adam topu eskisinden en az beşte bir daha sık kendisi kazanır', L.length > 200 && b.mine >= a.mine * 1.2, `${a.mine} → ${b.mine}`); check('rakibin önüne daha erken geçer, yanına daha geç varmaz', b.front < a.front - 0.15 && b.near <= a.near, `${a.front.toFixed(2)} → ${b.front.toFixed(2)} s, ${a.near.toFixed(2)} → ${b.near.toFixed(2)} s`);
  check('takım topu daha seyrek geri almaz, daha çok gol yemez', b.won >= a.won && b.goals <= a.goals + 2, `top ${a.won} → ${b.won}, gol ${a.goals} → ${b.goals}`);
  const each = LEVELS.map((l) => { const [x, y] = pair((m) => m.level === l); return { ok: x.n > 30 && y.front < x.front && y.mine >= x.mine, info: `${l}: ${x.mine} → ${y.mine}, ${x.front.toFixed(2)} → ${y.front.toFixed(2)} s` }; }); check('her zorlukta', each.every((e) => e.ok), each.map((e) => e.info).join(' | '));
}

// ------------------------------------------------------------------
head('3. DÜĞMELER, BIRAKILAN ADAMDAN SONRA');
{
  /** nobody's ball between two of ours, no rival near. He plays the further one, the mark is on the one who gets there first */
  const stage = (i: number, old: boolean, press: (I: Input, n: number, s: Sim) => void) => {
    const s = new Sim({ half: 600, difficulty: LEVELS[i % 3], seed: 80 + i, human: true }, [0.8, 0.82]), R = new Rng(i + 3), c = s.me, [a, q] = [s.ps[9], s.ps[10]], b = s.ball; s.dir = [1, -1]; s.set = null; s.phase = 'play'; for (const p of s.ps) if (p.idx) Object.assign(p, { x: p.team ? 38 : -34, z: (p.idx - 5) * 5.5, vx: 0, vz: 0 }); s.putBall(0, 0); Object.assign(b, { lastTeam: 1, last: s.ps[20], vx: R.range(1, 2), vz: R.range(-0.6, 0.6) }); Object.assign(a, { x: -6.5, z: R.range(-2, 2), face: Math.PI / 2 }); Object.assign(q, { x: R.range(4.5, 5.5), z: R.range(-1.5, 1.5), face: -Math.PI / 2 }); s.sinceKick = 1; if (old) before(c); c.man = a; read(s); c.promise();
    const I = newInput(), out = { chose: false, got: false, kick: '' as string, wants: '' as string }; for (let n = 0; n < 110; n++) { const p = c.man, l = hyp(b.x - p.x, b.z - p.z) || 1; I.mx = (b.x - p.x) / l; I.mz = (b.z - p.z) / l; /* he runs at the ball, whoever he is */ press(I, n, s); s.step(DT, I); if (I.change.pressed) { out.chose = c.man === q; out.wants = c.wants; } if (b.owner === q) out.got = true; for (const e of s.events.splice(0)) if (e.e === 'kick' && e.p === q) out.kick ||= e.kind; } return out;
  };
  const N = 20, run = (old: boolean, f: (I: Input, n: number) => void) => Array.from({ length: N }, (_, i) => stage(i, old, f)), D = (I: Input, on: boolean) => { hold(I, 'tackle', on); hold(I, 'shoot', on); };
  const early = (I: Input, n: number) => { D(I, n >= 2 && n < 8); hold(I, 'change', n === 10); }, was = run(true, early), now = run(false, early); check('önceki adam için basılan D, Q ile alınan adama topu vurdurmaz', now.every((r) => r.chose && r.got && !r.kick), `istemsiz vuruş ${was.filter((r) => r.kick).length} → ${now.filter((r) => r.kick).length} / ${N}`);
  const later = run(false, (I, n) => { hold(I, 'change', n === 4); D(I, n >= 12 && n < 18); }); check('Q sonrasında yeni adam için basılan D erken vuruştur, işler', later.every((r) => r.chose && r.kick), `${later.filter((r) => r.kick).length}/${N}`);
  const same = run(false, (I, n) => { hold(I, 'change', n === 6); hold(I, 'pass', n >= 6 && n < 14); }); check('Q ile aynı adımda basılan pas yeni adamındır', same.every((r) => r.chose && r.wants === 'pass'), `${same.filter((r) => r.wants === 'pass').length}/${N}`);
}

// ------------------------------------------------------------------
head('4. BAŞTAN SONA AYNI MAÇLAR, ESKİ KURALLA VE YENİSİYLE');
class Tally {
  steps = 0; /** with his man on the goal side of the ball, no further than 8 m */ front = 0; /** times his man was out of it while a rival had the ball */ out = 0; presses = 0; /** the marked man in the very step of the press, and the ones that got somebody else although no ball had come in between */ right = 0; wrong = 0; /** two presses in a row, and those that led back to the man he had just left */ twice = 0; again = 0;
  /** men changed by the game, and changes back to the man before within a second and a half, whoever made them */ game = 0; fro = 0; /** changes of the mark, and back within half a second */ hops = 0; flick = 0; /** seen a fifth of a second ago: still the same man? */ seen = 0; kept = 0;
  steals = 0; xg = 0; goals = 0; /** a kick out of a button that was pressed for the man before */ stray = 0; /** his man goes in by himself, and that although he cannot have seen him yet */ lunges = 0; rash = 0; twins = 0;
}
const whole = (seed: number, seats: readonly Side[], old: boolean) => {
  const s = match(seed, seats), T = new Tally(), C = s.people.all, b = s.ball; if (old) C.forEach(before);
  const P = C.map((c, i) => ({ c, hand: new Hand(seed * 7 + i), R: new Rng(seed * 3 + i), sight: 0, last: -99, second: -1, left: null as Pl | null, mark: null as Pl | null, prior: null as Pl | null, age: 0, eye: [] as (Pl | null)[], was: null as { p: Pl; n: number } | null, quiet: -99, gave: -99, out: false }));
  for (let n = 0; n < 60 * 400 && s.phase !== 'full'; n++) {
    const live = s.phase === 'play' && !s.pk, I = P.map((h) => {
      const { c } = h, J = h.hand.step(s, c, n - h.sight), foe = live && (b.owner ? b.owner.team !== c.team : b.lastTeam !== c.team), q = c.next, p = c.man, front = infront(s, p, 8), out = foe && !!b.owner && !front && hyp(b.x - p.x, b.z - p.z) > 3; if (foe) T.steps++; if (foe && front) T.front++; if (out && !h.out) T.out++; h.out = out;
      if (q !== h.mark) { if (q && h.mark && foe) { T.hops++; if (q === h.prior && h.age < 30) T.flick++; } h.prior = h.mark; h.mark = q; h.age = 0; } else h.age++; const eye = h.eye.length < 12 ? null : h.eye.shift()!; h.eye.push(foe && q && h.age >= 11 ? q : null); if (eye && foe && q) { T.seen++; if (eye === q || eye === p) T.kept++; }
      // he sees the mark, his own man is out of it, down goes his finger. Now and then once more right after it: he wants neither of the two
      const more = n === h.second && foe && !!q, on = more || (foe && !!q && h.age >= 23 && n - h.last > 50 && beaten(s, p)); if (more) { T.twice++; if (q === h.left) T.again++; } else if (on && h.R.chance(0.3)) h.second = n + h.R.int(9, 20); if (on) { h.last = n; h.left = p; } hold(J, 'change', on); return J;
    });
    const men = C.map((c) => c.man), marks = C.map((c) => c.next), up = men.map((p) => p.state === 'move'); s.step(DT, I); const E = s.events.splice(0); if (C.length > 1 && C[0].man === C[1].man) T.twins++;
    P.forEach((h, i) => {
      const { c } = h, J = I[i], q = c.man, free = live && b.owner?.team !== c.team && b.target?.team !== c.team, twin = P.some((k, j) => j !== i && k.c.team === c.team && marks[j] === marks[i] && I[j].change.pressed);
      if (J.change.pressed && marks[i] && live) { T.presses++; if (q === marks[i]) T.right++; else if (free && !twin && s.phase === 'play' /* not the whistle in this very step */) T.wrong++; h.quiet = n; } if (J.shoot.pressed || J.pass.pressed || J.through.pressed || J.lob.pressed) h.quiet = -99; if (n - h.quiet < 90 && E.some((e) => e.e === 'kick' && e.p === q)) { T.stray++; h.quiet = -99; }
      if (q !== men[i]) { h.sight = n + EYE; if (free) { if (h.was?.p === q && n - h.was.n < 90) T.fro++; if (!J.change.pressed) { T.game++; h.gave = n; } } h.was = { p: men[i], n }; } else if (q.state === 'charge' && up[i] && !J.tackle.pressed) { T.lunges++; if (n - h.gave <= 10) T.rash++; } if (E.some((e) => e.e === 'steal' && e.p === q)) T.steals++;
    });
    for (const e of E) { if (e.e === 'kick' && e.p.team && b.shot && STRIKES.includes(e.kind)) T.xg += xg(look(s, e.p)); if (e.e === 'goal' && e.team) T.goals++; } usher(s);
  }
  return T;
};
for (const [name, seats, N] of [['tek kişi', [0], 10], ['karşılıklı', [0, 1], 15], ['aynı takım', [0, 0], 15]] as const) {
  const [a, b] = [true, false].map((old) => { const S = new Tally(); for (let g = 0; g < N; g++) { const T = whole(7000 + g, seats, old); for (const k of Object.keys(S) as (keyof Tally)[]) S[k] += T[k]; } return S; }), per = (T: Tally, k: keyof Tally) => part(T[k] * 3600, T.steps), min = (k: keyof Tally) => `${per(a, k).toFixed(1)} → ${per(b, k).toFixed(1)}`;
  tell(`${name}, ${N} maç, savunmanın dakikası başına: oyunun değiştirdiği ${min('game')}, tuş ${min('presses')}, işaretin değişmesi ${min('hops')}, yarım saniyede dönmesi ${min('flick')}, gördüğü işareti alan ${pc(a.kept, a.seen)} → ${pc(b.kept, b.seen)}, kendi çaldığı top ${min('steals')}${seats[1] === 1 ? '' : `, yenen xG ${a.xg.toFixed(2)} → ${b.xg.toFixed(2)}, gol ${a.goals} → ${b.goals}`}`);
  check(`${name}: tuş işaretli adamı aynı adımda verir`, b.presses > 30 * N && b.wrong === 0 && b.twins === 0, `${b.right}/${b.presses}, kalanında top bize geldi ya da düdük çaldı${seats[0] === seats[1] ? ' ya da eşi aynı adama bastı' : ''}`); check(`${name}: az önceki adama ters geçiş en az beşte bir azalır`, per(b, 'fro') < per(a, 'fro') * 0.8, `dakikada ${min('fro')}`);
  check(`${name}: art arda basış bıraktığı adama daha seyrek döner`, b.twice > 5 * N && part(b.again, b.twice) < part(a.again, a.twice), `${a.again}/${a.twice} → ${b.again}/${b.twice}`); check(`${name}: adamı daha uzun süre topun önünde, daha seyrek işin dışında`, part(b.front, b.steps) > part(a.front, a.steps) && per(b, 'out') < per(a, 'out'), `süre ${pc(a.front, a.steps)} → ${pc(b.front, b.steps)}, dakikada ${min('out')} kez`);
  check(`${name}: önceki adamın düğmesi vurmaz, görmediği adam kendi dalmaz`, b.stray === 0 && b.rash === 0 && b.lunges > 0, `istemsiz vuruş ${a.stray} → ${b.stray}, erken dalış ${a.rash} → ${b.rash}, yerinde ${b.lunges - b.rash}`);
}
{ const s = match(9), c = s.me; for (let i = 0; i < 600; i++) s.step(DT, newInput()); s.phase = 'play'; s.set = null; s.gain(s.ps[19]); s.step(DT, newInput()); const t = performance.now(), n = 20000; for (let i = 0; i < n; i++) void c.next; const us = ((performance.now() - t) / n) * 1000; check('işaret sorusu ucuz', us < 60 && !!c.next, `${us.toFixed(1)} µs`); }

console.log(`\n${((performance.now() - began) / 1000).toFixed(0)} s`); console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
