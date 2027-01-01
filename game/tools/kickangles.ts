// node tools/kickangles.ts [CPU matches] - can a human body do what our players do with the ball?
// 1. examples: straight, side, back and first-time passes, shots with the back to goal - by the keys and by the computer
//    the first-time shot also in many matches (tools/aim.ts): where one single shot goes is luck, where all of them go is not
//    the first-time pass until its man has the ball: down the arrow, or into the run of the one who has just played it (every way of that: tools/returnpass.ts)
// 2. matches: angle between hips and ball against its speed, for the computer and for random keys
// Every limit below is checked; the exit code is 1 when one of them is broken.
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName, type Input, type KickKind, type KickPlan, type Pl } from '../src/game/types.ts';
import { faults as astray, stray, summary, volley } from './aim.ts';

const MATCHES = +(process.argv[2] ?? 32), DT = 1 / 60, DEG = 180 / Math.PI;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), hyp = Math.hypot;

// ------------------------------------------------------------------ what a body can do (measured here on purpose, not imported from the game)
const LIMIT = {
  heel: { target: 10, speed: 11, height: 0.45, off: 55 },   // metres, m/s, metres, degrees off straight back
  /** degrees between the hips and the way the ball leaves */
  angle: { pass: 75, through: 75, lob: 70, cross: 70, clear: 70, chip: 60, shot: 55, volley: 75, header: 80 } as Partial<Record<KickKind, number>>,
  strong: { speed: 12, head: 20, angle: 60 },               // no hard ball without facing it
  fast: 48,                                                 // m/s, a storm shot; nothing is ever quicker
  reach: { foot: 1.0, air: 1.2 },                           // metres from the middle of the body to the ball at contact
  spin: 11,                                                 // rad/s while he prepares and strikes
  ghost: 25,                                                // m/s2: the ball speeds up or leaves its way while no foot can reach it (it may slow down on the grass)
  off: { shot: 20, pass: 25 },                              // degrees between the ball and the arrow
  /** the man a first-time pass is for: m/s from which on he runs and below which he stands, seconds until he has the ball. The others are explained at Meet */
  meet: { runs: 3, stands: 1, time: 1.5, aim: 5, stride: 10, gap: 1.5, back: 0.5, pace: 1 / 3 },
};
const AIR = ['header', 'volley', 'bicycle'], HANDS = ['gkthrow', 'gkkick', 'throwin'];

// ------------------------------------------------------------------ watching a match
interface Kick { kind: KickKind; heel: boolean; human: boolean; speed: number; angle: number; reach: number; target: number; wait: number; spin: number; ghost: number; height: number; first: boolean; x: number; z: number; vx: number; vz: number; to: Pl | null; /** where the game wants the two of them to meet */ tx: number; tz: number }
interface Live { k: KickPlan; t: number; face: number; spin: number; ghost: number; x: number; z: number; vx: number; vz: number }
/** collects every kick in open play, and why the others came to nothing */
function watch(s: Sim) {
  const kicks: Kick[] = [], lost: Record<string, number> = {}, live = new Map<number, Live>(), emit = s.emit.bind(s); let heel: { q: Kick; by: Pl } | null = null;
  const lose = (p: Pl, why: string) => { lost[why] = (lost[why] ?? 0) + 1; live.delete(p.id); };
  s.emit = (e) => {
    emit(e); if (e.e !== 'kick' || HANDS.includes(e.kind) || s.rules.direct) return;
    const p = e.p, b = s.ball, k = p.kick!, L = live.get(p.id), turned = Math.abs(wrap(p.face - (L?.face ?? p.face))) / DT;
    const q: Kick = { kind: e.kind, heel: !!k.heel, human: s.cfg.human && !p.team, speed: hyp(b.vx, b.vz), angle: Math.abs(wrap(Math.atan2(b.vx, b.vz) - p.face)) * DEG, reach: hyp(b.x - p.x, b.z - p.z), target: b.target ? hyp(b.target.x - b.x, b.target.z - b.z) : 0, wait: L ? s.now - L.t : 0, spin: Math.max(L?.spin ?? 0, turned), ghost: L?.ghost ?? 0, height: b.y, first: !!k.first, x: b.x, z: b.z, vx: b.vx, vz: b.vz, to: b.target, tx: b.target?.tx ?? 0, tz: b.target?.tz ?? 0 };
    kicks.push(q); live.delete(p.id); heel = q.heel ? { q, by: p } : null;
  };
  /** call it after every step */
  const look = () => {
    const b = s.ball; if (heel) { if (b.owner || b.last !== heel.by) heel = null; else heel.q.height = Math.max(heel.q.height, b.y); }
    for (const p of s.ps) {
      const k = p.kick, d = hyp(b.x - p.x, b.z - p.z); let L = live.get(p.id), stop = s.phase !== 'play' ? 'oyun durdu' : '';
      if (L && L.k !== k) { lose(p, stop || (p.state === 'down' ? 'müdahale' : b.owner === p ? 'YUTULDU' : 'top kaçtı')); L = undefined; }
      else if (L && k?.done) lose(p, k.first ? 'gelişine ıska' : AIR.includes(k.kind) ? 'havada ıska' : stop || (b.owner && b.owner !== p ? 'rakip aldı' : d > 1 ? 'top uzakta' : 'BAŞKA'));
      if (p.state !== 'kick' || !k || k.done || HANDS.includes(k.kind) || s.set?.taker === p) { live.delete(p.id); continue; }
      if (L) {
        if (!AIR.includes(k.kind)) L.spin = Math.max(L.spin, Math.abs(wrap(p.face - L.face)) / DT);
        if (b.owner === p && Math.min(d, hyp(L.x - p.x, L.z - p.z)) > LIMIT.reach.foot) { // men move first, then the ball: his foot meets it where it was
          const v = hyp(L.vx, L.vz) || 1, ux = L.vx / v, uz = L.vz / v, along = b.vx * ux + b.vz * uz; L.ghost = Math.max(L.ghost, hyp(Math.max(0, along - v, -along), b.vx * uz - b.vz * ux) / DT);
        }
      } else live.set(p.id, (L = { k, t: s.now - DT, face: 0, spin: 0, ghost: 0, x: 0, z: 0, vx: 0, vz: 0 }));
      L.face = p.face; L.x = b.x; L.z = b.z; L.vx = b.vx; L.vz = b.vz;
    }
  };
  return { kicks, lost, look };
}
/** everything that is wrong with a kick */
function faults(q: Kick): string[] {
  const f: string[] = [], H = LIMIT.heel, air = AIR.includes(q.kind);
  if (q.heel) {
    if (q.kind !== 'pass') f.push('heel ' + q.kind); if (q.target > H.target) f.push('heel target'); if (q.speed > H.speed + 0.01) f.push('heel speed'); if (q.height > H.height) f.push('heel height'); if (180 - q.angle > H.off) f.push('heel angle');
  } else if (q.kind !== 'bicycle') { if (q.angle > (LIMIT.angle[q.kind] ?? 180)) f.push(q.kind + ' angle'); if (q.speed > (air ? LIMIT.strong.head : LIMIT.strong.speed) && q.angle > LIMIT.strong.angle) f.push('strong and off axis'); }
  if (q.speed > LIMIT.fast) f.push('too fast'); if (q.reach > (air ? LIMIT.reach.air : LIMIT.reach.foot)) f.push('contact out of reach'); if (!air && q.spin > LIMIT.spin) f.push('spin'); if (q.ghost > LIMIT.ghost) f.push('ball moved without a foot');
  return f;
}

/** What becomes of a first-time pass, seen from the man it is for, by where he and the ball really are. The place the game has in mind for the two of them is only what that is compared with */
interface Meet {
  /** he is the one the arrow showed when the button went down */ right: boolean; /** he has just played it to the other one himself */ giver: boolean; /** degrees he is off the arrow at the strike */ seen: number; /** his pace then, m/s */ run: number;
  /** degrees between the ball and the place it is meant for */ aim: number; /** and the one his own run has taken him to by the time he gets it */ stride: number; /** metres between the place it is meant for and where he takes it */ gap: number;
  /** metres he has to come back for it */ back: number; /** the least that is left of his pace on the way, 1 = all of it */ pace: number; /** seconds until somebody has it */ time: number; /** it is him, and he keeps it */ got: boolean;
}
/** The other half of a one-two: he runs on, so the ball goes where he will be and not down the arrow. Nobody else is excused from the arrow */
const returns = (c: Case, m: Meet | null) => c.giver === 'runs' && !!m && m.giver && m.run > LIMIT.meet.runs;
/** everything that is wrong with it */
function misses(c: Case, m: Meet | null): string[] {
  if (!m) return ['kimseye değil']; const f: string[] = [], L = LIMIT.meet; if (!m.right) f.push('okun gösterdiği adama değil'); if (!m.got) f.push('hedefi topu alamadı');
  if (c.giver === 'stands' && !(m.giver && m.run < L.stands)) f.push('yerinde duran verene değil'); if (c.giver !== 'runs') return f;
  if (!returns(c, m)) f.push('koşan verene değil'); if (m.seen > LIMIT.off.pass) f.push('koşan adam oktan uzak'); if (m.aim > L.aim) f.push('buluşma yerine değil'); if (m.stride > L.stride) f.push('koşu yoluna değil');
  if (m.gap > L.gap) f.push('başka yerde aldı'); if (m.back > L.back) f.push('top için geri döndü'); if (m.pace < L.pace) f.push('koşusunu kesti'); return f;
}

// ------------------------------------------------------------------ examples
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.down = on; q.t = on ? q.t + DT : 0; };
/** two sides on the pitch, everybody out of the way: he runs towards +x (his own goal is there when `back`) */
function stage(human: boolean, back = false) {
  const s = new Sim({ half: 600, difficulty: 0.76, seed: 11, human }, [0.8, 0.8]); s.phase = 'play'; s.set = null; if (back) s.dir = [-1, 1];
  const p = s.ps[7], d = s.dir[0]; for (const q of s.ps) { const i = q.idx; q.x = q.team ? d * (i ? 44 : 49) : d * (i ? -40 : -49); q.z = i ? (i - 5.5) * 5 : 0; q.cool = 0; }
  s.sinceKick = 0; p.x = back ? -30 : -6; p.z = 0; p.face = Math.PI / 2; s.ctrl = p; s.putBall(p.x + 0.5, 0); s.gain(p); return { s, p, I: newInput(), W: watch(s) };
}
const RUN: Record<string, number> = { stand: 0, jog: 5.8, sprint: 8.2 };
interface Case { name: string; by: 'keys' | 'cpu'; run: string; key: BtnName; /** off his way */ deg: number; dist: number; first?: boolean; back?: boolean; /** ticks into the stride when the button goes down */ at?: number; /** a first-time pass back to the man it came from: he runs on as the game has it, or is kept where he is until the strike */ giver?: 'runs' | 'stands'; /** seconds until contact at the most */ max: number }
/** a man and a team-mate `deg` degrees off his way: press the button, or let the computer decide, and watch what the body does */
function play(c: Case) {
  const { s, p, I, W } = stage(c.by === 'keys', c.back), keys = c.by === 'keys', shot = c.key === 'shoot', a = Math.PI / 2 + c.deg / DEG, mate = s.ps[8], from = s.ps[6], ticks = shot ? 22 : 5;
  const step = () => { const x = p.x, z = p.z, bx = s.ball.x, bz = s.ball.z; s.step(DT, I); W.look(); for (const k of BTNS) I[k].pressed = I[k].released = false; return Math.max(hyp(p.x - x, p.z - z), s.ball.owner === p ? hyp(s.ball.x - bx, s.ball.z - bz) : 0); };
  /** degrees between the arrow and him */
  const beside = (m: Pl) => Math.abs(wrap(Math.atan2(m.x - p.x, m.z - p.z) - a)) * DEG;
  /** goes with a first-time pass until somebody has it, and a moment longer */
  const follow = (q: Kick, to: Pl): Meet => {
    const b = s.ball, { x, z, vx, vz } = to, run = hyp(vx, vz), way = Math.atan2(q.vx, q.vz), off = (X: number, Z: number) => Math.abs(wrap(Math.atan2(X - q.x, Z - q.z) - way)) * DEG, along = (X: number, Z: number) => (X * vx + Z * vz) / (run || 1);
    const m: Meet = { right: to === shown, giver: to === from, seen: beside(to), run, aim: off(q.tx, q.tz), stride: 0, gap: 0, back: 0, pace: 1, time: 0, got: false }; let far = 0;
    while (!b.owner && s.phase === 'play' && m.time < LIMIT.meet.time) { step(); m.time += DT; const on = along(to.x - x, to.z - z); far = Math.max(far, on); m.back = Math.max(m.back, far - on); m.pace = Math.min(m.pace, along(to.vx, to.vz) / (run || 1)); }
    m.stride = off(x + vx * m.time, z + vz * m.time); m.gap = hyp(b.x - q.tx, b.z - q.tz); m.got = b.owner === to; for (let i = 0; i < 12; i++) { step(); m.got &&= b.owner === to; } return m;
  };
  const put = () => { if (!shot) { mate.x = p.x + Math.sin(a) * c.dist; mate.z = p.z + Math.cos(a) * c.dist; mate.vx = mate.vz = 0; } };
  if (c.first) { // somebody else plays it to him, he wants to get rid of it at once: a pass from the front, a shot from a cutback
    p.x = shot ? F.HX - 12 : 0; from.x = p.x + (shot ? 5 : 13); from.z = shot ? -12 : 0; if (shot) for (const q of s.ps) if (q.team && q.idx) q.x = -30; p.face = Math.atan2(from.x - p.x, from.z - p.z); from.face = p.face + Math.PI;
    s.now = 0.8; s.ball.owner = null; s.putBall(from.x + Math.sin(from.face) * 0.5, from.z + Math.cos(from.face) * 0.5); s.gain(from); s.ctrl = from; s.startKick(from, 'pass', 0.3, 0, 0, p); for (let i = 0; i < 12; i++) step();
  } else if (keys) { I.mx = c.run === 'stand' ? 0 : 1; I.sprint = c.run === 'sprint'; for (let i = 0; i < 50 + (c.at ?? 0); i++) step(); }
  else { p.vx = RUN[c.run]; p.run = c.run === 'sprint'; p.think = 9; s.dr = { u: 0, T: 0.5, h: p.face, push: p.vx * (p.run ? 0.105 : 0.036), side: 1, vy: 0 }; s.ball.x = p.x + 0.46 + p.vx * 0.014; s.ball.vx = p.vx; }
  put(); W.kicks.length = 0; const out = { kick: null as Kick | null, t: 0, jump: 0, off: 0, meet: null as Meet | null }, spot = { x: from.x, z: from.z, vx: 0, vz: 0 };
  /** a tap is for the nearest man the arrow is at */
  const shown = s.mates(0).filter((m) => m !== p && beside(m) <= LIMIT.off.pass).sort((m, o) => hyp(m.x - p.x, m.z - p.z) - hyp(o.x - p.x, o.z - p.z))[0];
  if (!c.first && !keys) { if (shot) s.startKick(p, 'shot', 0.7, 0, 0, null); else s.startKick(p, c.key === 'through' ? 'through' : c.key === 'lob' ? 'lob' : 'pass', 0.4, 0, 0, mate); }
  else if (!shot) { I.sprint = false; I.mx = Math.round(Math.sin(a) * 1e3) / 1e3; I.mz = Math.round(Math.cos(a) * 1e3) / 1e3; }      // for a shot he keeps running the way he was
  for (let i = 0; i < 90 && !out.kick; i++) { if (keys) hold(I, c.key, i < ticks); if (c.first && s.ball.owner !== p && !p.kick) put(); if (c.giver === 'stands') Object.assign(from, spot); out.jump = Math.max(out.jump, step()); out.t += DT; out.kick = W.kicks.find((k) => !c.first || k.to !== p) ?? null; }
  if (out.kick) { const q = out.kick, want = shot ? Math.atan2(s.goalX(0) - p.x, -p.z) : a; out.off = Math.abs(c.first && shot ? stray(q.x, q.z, q.vx, q.vz, s.goalX(0)) /* off the half of the goal he goes for: the middle is not where he wants it */ : wrap(Math.atan2(q.vx, q.vz) - want) * DEG); if (c.first && !shot && q.to) out.meet = follow(q, q.to); for (let i = 0; i < 25; i++) step(); }
  if (keys && !c.first) out.t -= ticks * DT; return out;
}
const CASES: Case[] = []; for (const by of ['keys', 'cpu'] as const) {
  for (const run of ['stand', 'jog', 'sprint']) for (const [deg, name] of [[0, 'düz'], [45, 'çapraz'], [90, 'yan'], [135, 'geri çapraz'], [180, 'geri']] as const) {
    const quick = deg <= 90, max = (quick ? 0.16 : 0.42) + (run === 'sprint' ? 0.18 : 0); CASES.push({ name: `${name} pas 14 m`, by, run, key: 'pass', deg, dist: 14, max });
    if (!quick) CASES.push({ name: `${name} pas 5 m`, by, run, key: 'pass', deg, dist: 5, max }); if (deg === 180) CASES.push({ name: 'geri ara pas 12 m', by, run, key: 'through', deg, dist: 12, max }, { name: 'geri havadan 24 m', by, run, key: 'lob', deg, dist: 24, max: max + 0.05 });
  }
  for (const run of ['stand', 'jog', 'sprint']) CASES.push({ name: 'ters şut', by, run, key: 'shoot', deg: 180, dist: 0, back: true, max: 0.62 + (run === 'sprint' ? 0.12 : 0) }, { name: 'düz şut', by, run, key: 'shoot', deg: 0, dist: 0, max: 0.24 + (run === 'sprint' ? 0.18 : 0) });
  CASES.push({ name: 'gelişine şut', by, run: 'stand', key: 'shoot', deg: 0, dist: 0, first: true, max: 1.5 });
}
for (const at of [6, 12, 18, 24]) CASES.push({ name: `düz pas, adım ${at}`, by: 'keys', run: 'sprint', key: 'pass', deg: 0, dist: 14, at, max: 0.34 }, { name: `geri pas 22 m, adım ${at}`, by: 'keys', run: 'sprint', key: 'pass', deg: 180, dist: 22, at, max: 0.6 });
for (const [deg, name] of [[0, 'gelişine geldiği yere'], [90, 'gelişine yana'], [180, 'gelişine arkaya']] as const) for (const dist of deg ? [5, 15] : [15]) CASES.push({ name: `${name} ${dist} m`, by: 'keys', run: 'stand', key: 'pass', deg, dist, first: true, giver: deg ? undefined : 'runs', max: 1.5 });
CASES.push({ name: 'gelişine duran verene 15 m', by: 'keys', run: 'stand', key: 'pass', deg: 0, dist: 15, first: true, giver: 'stands', max: 1.5 });      // the same once more, but he stays where he has played it from: down the arrow, like any other pass

let bad = 0; const fail = (what: string) => { bad++; console.log('  HATA', what); }, n1 = (x: number, w = 6) => x.toFixed(1).padStart(w), n2 = (x: number, w = 6) => x.toFixed(2).padStart(w);
console.log('ÖRNEKLER'.padEnd(40), ' temas s   m/s  açı°  sapma°  uzaklık  dönüş');
for (const c of CASES) {
  const r = play(c), q = r.kick, name = `${c.by === 'keys' ? 'tuş' : 'cpu'} ${c.run.padEnd(6)} ${c.name}`; if (!q) { console.log(name); fail('komut yutuldu'); continue; }
  console.log(name.padEnd(40), n2(r.t, 8), n1(q.speed), n1(q.angle, 5), n1(r.off, 7), n2(q.reach, 8), n1(q.spin, 6), q.heel ? '  topuk' : q.first ? '  ilk dokunuş' : '');
  for (const f of faults(q)) fail(f); if (r.t > c.max) fail(`geç kaldı: ${r.t.toFixed(2)} > ${c.max.toFixed(2)} s`); if (r.jump > 0.42) fail(`sıçrama ${r.jump.toFixed(2)} m`); if (r.off > (c.key === 'shoot' ? LIMIT.off.shot : LIMIT.off.pass) && !returns(c, r.meet)) fail('yanlış yöne');
  if (c.first && c.key === 'pass') {
    const m = r.meet; if (m) console.log(`  hedef ${m.giver ? 'topu veren' : 'öteki'}, ${n1(m.run, 0)} m/s, oktan ${n1(m.seen, 0)}°, topu ${m.got ? `${n2(m.time, 0)} s sonra aldı` : 'ALAMADI'}`);
    if (m && c.giver === 'runs') console.log(`  top buluşma yerinden ${n1(m.aim, 0)}°, koşu yolundan ${n1(m.stride, 0)}° saptı; ${n2(m.gap, 0)} m ötede aldı, ${n2(m.back, 0)} m geri döndü, hızı en az %${(m.pace * 100).toFixed(0)}`); for (const f of misses(c, m)) fail(f);
  }
  if (c.first && c.key === 'shoot') for (const from of [-1, 1] as const) { const a = volley({ keys: c.by === 'keys', from }, 120); console.log(`  120 maçta, pas ${from > 0 ? '+' : '-'} yandan`.padEnd(30), summary(a)); if (a.length < 60) fail(`yalnız ${a.length} şut`); for (const f of astray(a)) fail(f); }
}

// ------------------------------------------------------------------ the button must never play it back towards his own goal by itself
{
  const back = (name: string, keys: (I: Input, i: number) => void, want: (vx: number, to: Pl | null) => boolean) => {
    const { s, p, I, W } = stage(true), gk = s.ps[0], d = s.dir[0]; p.x = -30; p.z = 1; gk.x = -47; gk.z = 0; p.face = -Math.PI / 2; for (const q of s.ps) if (!q.team && q.idx && q !== p) { q.x = -12 + (q.idx % 3) * 4; q.z = (q.idx - 5) * 5; } s.sinceKick = 0; s.ball.owner = null; s.putBall(-45, 0); s.ball.lastTeam = 0; s.ball.target = p; s.ball.vx = 14; s.ball.vz = 0.9;
    for (let i = 0; i < 150; i++) { keys(I, i); s.step(DT, I); W.look(); for (const k of BTNS) I[k].pressed = I[k].released = false; const q = W.kicks.find((k) => k.human); if (q) { console.log(name.padEnd(40), 'top', n1(q.vx * d), 'm/s ileri, hedef', q.to ? q.to.idx : '-'); if (!want(q.vx * d, q.to)) fail('kendi kalesine doğru'); return; } }
    console.log(name); fail('komut yutuldu');
  };
  const early = (I: Input, i: number) => hold(I, 'pass', i > 20 && i < 26), forward = (vx: number, to: Pl | null) => vx > 0 && to?.idx !== 0; console.log('\nTERS SEÇİM (kaleciden gelen top)');
  back('S, ok yok', early, forward);
  back('S, ileri ok', (I, i) => { I.mx = 1; early(I, i); }, forward);
  back('S geri okla, sonra yukarı ok', (I, i) => { I.mx = i < 40 ? -1 : 0; I.mz = i < 40 ? 0 : 1; early(I, i); }, (_, to) => to?.idx !== 0);
  back('top ayaktayken S, ok yok', (I, i) => hold(I, 'pass', i > 95 && i < 101), forward);
}

// ------------------------------------------------------------------ whole matches
function match(seed: number, human: boolean) {
  const s = new Sim({ half: human ? 60 : 110, difficulty: human ? 0.6 : 0.76, seed, human }, [0.8, 0.8]), I = newInput(), W = watch(s); s.setPhase('kickoff'); let r = seed * 7919, key: BtnName = 'pass', left = 0, t = 0; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  while (s.phase !== 'full' && !s.so && t++ < 40000) {
    if (human) { // random arrows and buttons: the nastiest player there is
      if (t % 20 === 0) { const a = Math.floor(rnd() * 9) * (Math.PI / 4), on = rnd() < 0.85; I.mx = on ? Math.cos(a) : 0; I.mz = on ? Math.sin(a) : 0; I.sprint = rnd() < 0.6; }
      if (left <= 0 && rnd() < 0.04) { key = (['pass', 'pass', 'through', 'shoot', 'lob'] as const)[Math.floor(rnd() * 5)]; left = 4 + Math.floor(rnd() * 26); }
      for (const k of BTNS) hold(I, k, k === key && left > 0); left--;
    }
    s.step(DT, I); W.look(); s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.5) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
  }
  return W;
}
function report(title: string, all: Kick[], lost: Record<string, number>, games: number) {
  const heels = all.filter((q) => q.heel), max = (a: Kick[], f: (q: Kick) => number) => a.reduce((m, q) => Math.max(m, f(q)), 0), mean = (a: Kick[], f: (q: Kick) => number) => a.reduce((m, q) => m + f(q), 0) / (a.length || 1), part = (a: Kick[], f: (q: Kick) => number, u: number) => a.map(f).sort((x, y) => x - y)[Math.floor(a.length * u)] ?? 0;
  console.log(`\n${title}: ${games} maç, ${all.length} vuruş, ${heels.length} topuk (en uzak hedef ${max(heels, (q) => q.target).toFixed(1)} m, hız ort ${mean(heels, (q) => q.speed).toFixed(1)} en çok ${max(heels, (q) => q.speed).toFixed(1)} m/s, yükseklik ${max(heels, (q) => q.height).toFixed(2)} m)`);
  console.log('kalça-top açısı'.padEnd(18), ...['0-30', '30-60', '60-90', '90-120', '120-150', '150-180'].map((x) => x.padStart(15)), '  temas s 50/90%  uzaklık 50/99%');
  for (const kind of ['pass', 'heel', 'through', 'lob', 'cross', 'clear', 'chip', 'shot', 'volley', 'header', 'bicycle']) {
    const a = all.filter((q) => (kind === 'heel' ? q.heel : q.kind === kind && !q.heel)); if (!a.length) continue;
    console.log(kind.padEnd(10), String(a.length).padStart(7), ...[0, 1, 2, 3, 4, 5].map((i) => { const b = a.filter((q) => Math.min(5, Math.floor(q.angle / 30)) === i); return (b.length ? `${b.length} (${mean(b, (q) => q.speed).toFixed(0)}/${max(b, (q) => q.speed).toFixed(0)})` : '-').padStart(15); }), n2(part(a, (q) => q.wait, 0.5), 10), n2(part(a, (q) => q.wait, 0.9), 5), n2(part(a, (q) => q.reach, 0.5), 9), n2(part(a, (q) => q.reach, 0.99), 5));
  }
  const count: Record<string, number> = {}; for (const q of all) for (const f of faults(q)) count[f] = (count[f] ?? 0) + 1; for (const [f, n] of Object.entries(count)) fail(`${f}: ${n}`);
  console.log(`en hızlı dönüş ${max(all.filter((q) => !AIR.includes(q.kind)), (q) => q.spin).toFixed(1)} rad/s, ayak yetişmeden topa en büyük ivme ${max(all, (q) => q.ghost).toFixed(0)} m/s², vurulamayan ${JSON.stringify(lost)}`); if ((lost.YUTULDU ?? 0) + (lost['BAŞKA'] ?? 0) > all.length * 0.005) fail('komut yutuldu');
}
console.log('\n(hücre: adet (ortalama/en yüksek hız m/s))'); for (const [title, human, games] of [['CPU-CPU', false, MATCHES], ['RASTGELE TUŞLAR', true, Math.max(2, MATCHES >> 1)]] as const) {
  const all: Kick[] = [], lost: Record<string, number> = {}; for (let i = 0; i < games; i++) { const W = match((human ? 900 : 50) + i, human); all.push(...W.kicks.filter((q) => !human || q.human)); for (const [k, n] of Object.entries(W.lost)) lost[k] = (lost[k] ?? 0) + n; } report(title, all, lost, games);
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi sınırların içinde'); process.exitCode = bad ? 1 : 0;
