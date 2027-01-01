// node tools/secondball.ts - what a keeper does with a ball that comes back, comes down or comes over
// 1. the shot that started it: off the bar, off the turf, high over his head. He used to turn his back on the pitch and punch it away faster than it came
// 2. laboratory, at both ends: plain shots, shots that leave the woodwork inwards and outwards, slow ones that drop on it, shots through a crowd of legs, crosses into one
// 3. the same questions in whole matches
// Three things hands do are measured apart. OPEN: he has seen it and turns it away. LATE: it has turned when he was on his way to it, his hands are only in its road. Neither ever
// gives it pace. FIST: he has gone up for a cross and hits it; how fast an arm must have moved for that follows from the ball alone.
// Every limit is measured here on purpose, not imported from the game; the exit code is 1 when one of them is broken.
import { Rng, wrapPi } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Ev, type Pl, type Save, type SaveKind } from '../src/game/types.ts';

const DT = 1 / 60, DEG = 180 / Math.PI, IDLE = newInput(), hyp = Math.hypot, T0 = Date.now();
let R = new Rng(3), bad = 0;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); };
const mid = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0;
const top = <T>(a: T[], f: (x: T) => number) => a.reduce<T | null>((m, x) => (m === null || f(x) > f(m) ? x : m), null);

type V = [number, number, number];
const HOWS = ['tuttu', 'açık el', 'son an', 'yumruk'] as const;
/** one contact. x runs from his goal (0) up the pitch; `in` and `off` are the ball in the instant before and after it */
interface Touch {
  how: (typeof HOWS)[number]; kind: SaveKind; clip: string; end: 0 | 1; in: V; off: V;
  /** from the middle of him to the ball, along the way he looks, metres; and that way itself, 0 = straight up the pitch, degrees */ ahead: number; face: number;
  /** a rival's shot is still on its way; seconds since the ball last came off the woodwork; metres to the nearest rival */ shot: boolean; wood: number; foe: number;
  /** the new way leads between the posts, or back through him; it was a goal before anybody else had the ball */ inward: boolean; through: boolean; goal: boolean; label: string;
}
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a: V) => hyp(...a), gain = (t: Touch) => len(t.off) - len(t.in);
/** how fast hand or arm went into the ball, m/s, along the push it has given. Leather gives back half of the pace they meet with; 0 or less = the hand only stood in the way or yielded */
const arm = (t: Touch) => { const j: V = [t.off[0] - t.in[0], t.off[1] - t.in[1], t.off[2] - t.in[2]], n = len(j) || 1; return (dot(t.off, j) + 0.5 * dot(t.in, j)) / n / 1.5; };

/** the worst of something, and where it was */
interface Worst { v: number; at: string }
const none = () => ({ /** degrees a keeper comes round in one step: running, every player turns by up to ten */ spin: { v: 0, at: '' }, /** metres a loose ball moves in one step beyond its own pace */ leap: { v: 0, at: '' }, /** and one he has caught, on its way into his arms: never as fast as it came. The picture has it between his hands anyway */ pull: { v: 0, at: '' } } satisfies Record<string, Worst>);
type Steps = ReturnType<typeof none>;
const more = (a: Worst, v: number, at: string) => { if (v > a.v) { a.v = v; a.at = at; } };

/** looks at the ball and at both keepers, step by step */
class Watch {
  touches: Touch[] = []; steps: Steps; private s: Sim; private label: () => string;
  private turned = -9; private wood = -9; /** contact made, new way not written yet */ private open: [Touch, Pl] | null = null; /** what each keeper is at, and how near the rivals were to the spot when he made up his mind */ private plans: { save: Save | null; foe: number }[] = [{ save: null, foe: 0 }, { save: null, foe: 0 }];
  constructor(s: Sim, steps: Steps, label: () => string) {
    this.s = s; this.steps = steps; this.label = label; const b = s.ball, emit = s.emit.bind(s), fly = s.fly.bind(s); let vz = b.vz, mine: V = [0, 0, 0];
    s.fly = (q, h, real) => { if (real && this.open) this.leaves(...this.open, [b.vx, b.vy, b.vz]); fly(q, h, real); };      // the first bit of its new way
    // somebody else may strike it within the same step. Then his work is what stood there before: vz is the last thing his hands write
    Object.defineProperty(b, 'vz', { enumerable: true, get: () => vz, set: (v: number) => { vz = v; if (this.open && !mine[0]) mine = [b.vx, b.vy, v]; } });
    s.emit = (e: Ev) => {
      if (e.e === 'save') { this.meets(e.gk, e.caught); mine = [0, 0, 0]; } if (e.e === 'post') this.wood = s.now; const turns = e.e === 'post' || e.e === 'kick' || e.e === 'touch' || e.e === 'block';
      if (turns && this.open) this.leaves(...this.open, mine); if (turns || e.e === 'save') this.turned = s.now; emit(e);
    };
  }
  private meets(g: Pl, caught: boolean) {
    const s = this.s, b = s.ball, v = g.save!, d = s.dir[g.team], v2 = b.vx ** 2 + b.vy ** 2 + b.vz ** 2, k = Math.max(0, Math.min(DT, ((v.x - b.x) * b.vx + (v.y - b.y) * b.vy + (v.z - b.z) * b.vz) / (v2 || 1))), seen = s.now - this.turned, late = seen < 0.224 && (!v.shot || seen < g.t - 0.01);
    const t: Touch = {
      how: caught ? 'tuttu' : late ? 'son an' : v.kind === 'punch' ? 'yumruk' : 'açık el', kind: v.kind, clip: g.clip, end: d > 0 ? 0 : 1, in: [b.vx * d, b.vy, b.vz], off: [0, 0, 0],
      ahead: (b.x + b.vx * k - g.x) * Math.sin(g.face) + (b.z + b.vz * k - g.z) * Math.cos(g.face), face: wrapPi(g.face - (Math.PI / 2) * d) * DEG,
      shot: b.shot?.by.team === 1 - g.team, wood: s.now - this.wood, foe: this.plans[g.team].foe, inward: false, through: false, goal: false, label: this.label(),
    };
    this.touches.push(t); this.open = caught ? null : [t, g];
  }
  private leaves(t: Touch, g: Pl, [vx, vy, vz]: V) {
    const s = this.s, b = s.ball, d = s.dir[g.team], q = Object.assign(s.ghost(), { vx, vy, vz }), sp = hyp(vx, vz) || 1, T = ((g.x - b.x) * vx + (g.z - b.z) * vz) / (sp * sp); this.open = null; t.off = [vx * d, vy, vz];
    t.through = T > 0.01 && Math.abs((g.x - b.x) * vz - (g.z - b.z) * vx) / sp < 0.2 && b.y + vy * T - 5.75 * T * T < 1.9;
    for (let i = 0; i < 90; i++) { s.fly(q, DT, false); if (-q.x * d > F.HX) { t.inward = Math.abs(q.z) < F.GW && q.y < F.GH; break; } }
  }
  step() {
    const s = this.s, b = s.ball, x = b.x, y = b.y, z = b.z, v = hyp(b.vx, b.vy, b.vz), held = b.owner, X = held?.x ?? 0, Z = held?.z ?? 0, face = [s.gk(0).face, s.gk(1).face], at = this.label(); s.step(DT, IDLE); if (s.phase !== 'play') return;
    const m = hyp(b.x - x, b.y - y, b.z - z), o = b.owner; if (!o && !held) more(this.steps.leap, m - Math.max(v, hyp(b.vx, b.vy, b.vz)) * DT, at); if (o && !o.idx && o.state === 'dive') more(this.steps.pull, held === o ? Math.min(m, hyp(b.x - x - o.x + X, b.y - y, b.z - z - o.z + Z)) : m - v * DT, `${o.save?.kind}, ${at}`);
    for (const t of [0, 1] as const) { const g = s.gk(t), P = this.plans[t]; if (g.save !== P.save) { P.save = g.save; P.foe = g.save ? s.space(g.save.x, g.save.z, (1 - t) as 0 | 1) : 0; } if (g.state === 'move' || g.state === 'dive') more(this.steps.spin, Math.abs(wrapPi(g.face - face[t])) * DEG, `${g.state === 'dive' ? g.save?.kind : 'ayakta'}, ${at}`); }
  }
}

/** what has to hold wherever the ball comes from */
function judge(T: Touch[], S: Steps) {
  const of = (how: Touch['how']) => T.filter((t) => t.how === how), late = of('son an'), fist = of('yumruk'), away = [...of('açık el'), ...late], pace = (t: Touch) => `${len(t.in).toFixed(1)} → ${len(t.off).toFixed(1)} m/s (${t.kind}, ${t.label})`, some = (a: Touch[]) => `${a.length} ${a.slice(0, 2).map((t) => `${t.how} ${t.clip}: ${t.label}`).join('; ')}`;
  const g = top(away, gain)!, a = top(away, arm)!, l = top(late, (t) => len(t.off) / len(t.in)), back = top(T, (t) => -t.ahead)!, thr = T.filter((t) => t.through), inw = T.filter((t) => t.inward);
  ok('açık el ve son an teması topa hız katmaz', gain(g) < 0, pace(g)); ok('kol itmez: yeni yol gelen hızla açıklanır', arm(a) < 1.5, `en çok ${arm(a).toFixed(1)} m/s, ${pace(a)}`);
  if (l) ok('son an: yönü yeni değişen top yalnız sönümlenir', len(l.off) < len(l.in) * 0.7 && Math.max(...late.map(arm)) < 0.5, `${late.length} temas, en çok ${(len(l.off) / len(l.in)).toFixed(2)} kat, kol ${Math.max(...late.map(arm)).toFixed(1)} m/s`);
  ok('top içinden geçmez, kendi kalesine gitmez', !thr.length && !inw.length, `içinden ${some(thr)}, kaleye ${some(inw)}`); ok('elleri önünde ya da yanındadır, arkasında değil', back.ahead > -0.25, `en geride ${back.ahead.toFixed(2)} m (${back.kind}, ${back.label})`);
  const pose = T.filter((t) => (t.how === 'tuttu' ? /gk_(punch|push|lowx|midx|topx)/ : /gk_(scoop|basket|high|claim|low|mid|top)(_M)?$/).test(t.clip)); ok('duruşu yaptığı işin duruşudur', !pose.length, some(pose));
  ok('kaleci bir karede dönüvermez', S.spin.v < 12, `en çok ${S.spin.v.toFixed(1)}° (${S.spin.at})`); ok('top sıçramaz', S.leap.v < 0.02 && S.pull.v < 0.2, `boşta ${(S.leap.v * 100).toFixed(1)} cm (${S.leap.at}), kucağa ${(S.pull.v * 100).toFixed(1)} cm (${S.pull.at})`);
  if (!fist.length) return; const f = top(fist, arm)!, q = top(fist, gain)!, side = top(fist, (t) => Math.abs(t.face))!, wrong = fist.filter((t) => t.shot || t.wood < 0.5 || t.foe > 2.5), astray = fist.filter((t) => t.off[0] < 1.5 || t.off[1] < 0.5 || t.ahead < 0.2);
  ok('yumruk kalabalıkta ortaya, şuta ve direkten dönene değil', !wrong.length, `${fist.length} yumruk, yersiz ${some(wrong)}`); ok('yumruk bir kolun verebileceği kadardır', arm(f) < 5 && fist.every((t) => gain(t) < (len(t.in) > 14 ? 0 : 4)), `kol en çok ${arm(f).toFixed(1)} m/s, en çok hızlanan ${pace(q)}`);
  ok('yumruk yukarı ve sahaya gider, göğsü de oraya bakar', !astray.length && Math.abs(side.face) < 90, `ters ${some(astray)}, en yan ${side.face.toFixed(0)}°`);
}
const report = (name: string, T: Touch[]) => console.log(`  ${name.padEnd(12)} ${String(T.length).padStart(4)} temas (${T.filter((t) => !t.end).length} + ${T.filter((t) => t.end).length}): ${HOWS.map((h) => { const a = T.filter((t) => t.how === h); return `${h} ${a.length}${h === 'tuttu' || !a.length ? '' : ` (${mid(a.map((t) => len(t.in))).toFixed(0)} → ${mid(a.map((t) => len(t.off))).toFixed(0)} m/s)`}`; }).join(', ')}; direkten ${T.filter((t) => t.wood < 3).length}, çeldikten sonra gol ${T.filter((t) => t.goal).length}`);

// ------------------------------------------------------------------ the scenes
interface Scene { s: Sim; g: Pl; d: number; /** the keeper's own men and the others */ own: Pl[]; foes: Pl[] }
/** a pitch without a match: the keeper of one end or the other, dry or wet */
function empty(n: number, seed: number): Scene { const t = (n & 1) as 0 | 1, s = new Sim({ half: 600, difficulty: 0.76, seed, human: false }, [0.8, 0.8]); s.setPhase('play'); s.set = null; s.now = 1; s.wet = (n >> 1) & 1; return { s, g: s.gk(t), d: s.dir[t], own: s.mates(t), foes: s.mates((1 - t) as 0 | 1) }; }
const only = (c: Scene, ...keep: Pl[]) => { for (const p of c.s.ps) p.off = p !== c.g && !keep.includes(p); };
const put = (c: Scene, p: Pl, x: number, z: number) => Object.assign(p, { x: c.d * (x - F.HX), z, face: ((p.team === c.g.team ? c.d : -c.d) * Math.PI) / 2 });
/** on the bisector, as in a match */
const ready = (c: Scene, [x, z]: [number, number], off: number, react: number) => { const L = hyp(x, z), o = Math.min(3.4, 0.9 + L * 0.1); put(c, c.g, (x / L) * o, (z / L) * o + off); c.g.react = react; };
/** the ball leaves `from` and gets to `to` after T seconds, if nobody is in the way */
function strike(c: Scene, by: Pl, from: [number, number], to: V, T: number, shot: boolean) {
  const { s, d } = c, b = s.ball; put(c, by, from[0] + 0.5, from[1]); by.cool = 2; s.putBall(d * (from[0] - F.HX), from[1]); (s as any).launch(d * (to[0] - F.HX), to[1], to[2], T); b.last = by; b.lastTeam = by.team; s.sinceKick = 0;
  if (shot) { b.shot = { by, t: 0, on: false, fine: false, dist: from[0], pen: false }; s.lastShot = { by, t: s.now }; }
}
const running = (c: Scene, men: Pl[]) => { for (const p of men) { put(c, p, R.range(2.5, 9), R.range(-5, 5)); p.vx = -c.d * R.range(0, 5); } };
/** woodwork: the bar or one of the posts, hit on any side of it */
const wood = (bar: boolean, half: number): V => (bar ? [0, F.GH + R.range(-0.19, 0.19), R.range(-half, half)] : [0, R.range(0.15, 2.4), (R.chance(0.5) ? 1 : -1) * (F.GW + R.range(-0.19, 0.19))]);
const told = (from: [number, number], to: V, v: number) => `${from[0].toFixed(0)} m, ${from[1].toFixed(0)} yandan, ${to[1].toFixed(2)} yükseğe, ${to[2].toFixed(2)} yana, ${v.toFixed(0)} m/s`;
const SCENES: [string, number, (c: Scene) => string][] = [
  ['düz şut', 2400, (c) => { const by = c.foes[9], from: [number, number] = [R.range(8, 25), R.range(-9, 9)], to: V = [0, R.range(0.15, 2.55), R.range(-3.85, 3.85)], v = R.range(18, 32); only(c, by); ready(c, from, R.range(-0.5, 0.5), R.range(0.1, 0.19)); strike(c, by, from, to, hyp(from[0], to[2] - from[1]) / v, true); return told(from, to, v); }],
  ['direğe şut', 4000, (c) => { const by = c.foes[9], men = [c.foes[10], c.foes[7], c.own[2], c.own[3]], from: [number, number] = [R.range(8, 22), R.range(-9, 9)], to = wood(R.chance(0.5), 3.9), v = R.range(18, 34); only(c, by, ...men); running(c, men); ready(c, from, R.range(-0.5, 0.5), R.range(0.1, 0.19)); strike(c, by, from, to, hyp(from[0], to[2] - from[1]) / v, true); return told(from, to, v); }],
  ['direğe düşen', 6000, (c) => { // a chip or a cross comes down on bar or post, and he stands right under it
    const by = c.foes[9], men = [c.foes[10], c.own[2]], from: [number, number] = [R.range(8, 24), R.range(-18, 18)], to = wood(R.chance(0.65), 3.6), T = R.range(0.8, 1.7); only(c, by, ...men); running(c, men); put(c, c.g, R.range(0.3, 2.6), to[2] * R.range(0.5, 1) + R.range(-0.8, 0.8)); strike(c, by, from, to, T, R.chance(0.4)); return told(from, to, hyp(from[0], to[2] - from[1]) / T);
  }],
  ['seken şut', 5000, (c) => { // three men between ball and goal, no plan of his survives them all
    const by = c.foes[9], men = [c.own[1], c.own[2], c.foes[10]], from: [number, number] = [R.range(10, 22), R.range(-8, 8)], to: V = [0, R.range(0.15, 2.3), R.range(-3.4, 3.4)], v = R.range(17, 28); only(c, by, ...men); ready(c, from, R.range(-0.4, 0.4), R.range(0.1, 0.19)); for (const p of men) { const u = R.range(0.15, 0.6); put(c, p, from[0] * u, from[1] * u + to[2] * (1 - u) + R.range(-0.5, 0.5)); } strike(c, by, from, to, hyp(from[0], to[2] - from[1]) / v, true); return told(from, to, v);
  }],
  ['orta', 3000, (c) => {
    const by = c.foes[8], sg = R.chance(0.5) ? 1 : -1, men = [5, 7, 9, 10].map((i) => c.foes[i]).concat([1, 2, 3, 4, 6].map((i) => c.own[i])), from: [number, number] = [R.range(2, 16), sg * R.range(12, 28)], to: V = [R.range(1.5, 7), R.range(1.7, 2.3), R.range(-3, 3)], D = hyp(from[0] - to[0], from[1] - to[2]), T = 0.74 + D * 0.021;
    only(c, by, ...men); put(c, c.g, 1.1, sg * 0.8); for (const p of men) put(c, p, to[0] + R.range(-1.5, 4.5), to[2] + R.range(-3.5, 3.5)); strike(c, by, from, to, T, false); c.s.ball.target = c.foes[9]; return `${told(from, to, D / T)}, ${to[0].toFixed(1)} m öne`;
  }],
];
/** four seconds of it, or until a field player has the ball or it is over */
function run(c: Scene, S: Steps, label: string): Touch[] {
  const { s, g } = c, w = new Watch(s, S, () => label);
  for (let i = 0; i < 240; i++) { w.step(); s.events.length = 0; const o = s.ball.owner, t = w.touches.at(-1); if (s.phase !== 'play') { if (t && t.how !== 'tuttu' && (s.phase as string) === 'goal') t.goal = true; break; } if (o && (o !== g || g.state !== 'dive')) break; }
  return w.touches;
}

console.log('1. Üst direkten çime, çimden kalecinin üstüne');
for (const n of [5, 0]) { // number 5 of rebounds.ts before there was a glove.ts, at its own end and at the other
  const c = empty(n, 4005), S = none(), from: [number, number] = [8.766731075011194, -0.9983093775808811], to: V = [0, 2.5210904923384074, -0.5529292864492161]; c.s.wet = 0; only(c, c.foes[9]); ready(c, from, -0.14708714396692812, 0.1683515250030905); strike(c, c.foes[9], from, to, hyp(from[0], to[2] - from[1]) / 24.52642686245963, true);
  const t = run(c, S, 'o şut').at(-1); ok(`${c.d > 0 ? 'sol' : 'sağ'} kale: yüzü topa ve sahaya dönük, hız katmadan`, !!t && t.wood < 3 && t.how !== 'yumruk' && gain(t) < 0 && t.ahead > 0.2 && Math.abs(t.face) < 90 && S.spin.v < 10, t ? `${t.how} (${t.kind}) ${len(t.in).toFixed(1)} → ${len(t.off).toFixed(1)} m/s, yüzü ${t.face.toFixed(0)}°, karede en çok ${S.spin.v.toFixed(1)}°. Önce: yumruk 8.2 → 12.2 m/s, yüzü -166°, tek karede 108°` : 'dokunmadı');
}

console.log('\n2. Laboratuvar');
{
  const all: Touch[] = [], S = none(), by: Record<string, Touch[]> = {};
  SCENES.forEach(([name, N, set], k) => { R = new Rng(100 + k); const T: Touch[] = (by[name] = []); for (let n = 0; n < N; n++) { const c = empty(n, 7000 + n), what = set(c); T.push(...run(c, S, `${name} ${n}: ${what}`)); } report(name, T); all.push(...T); });
  judge(all, S);
  const share = Object.values(by).map((T) => T.filter((t) => !t.end).length / T.length), cross = by.orta, fists = cross.filter((t) => t.how === 'yumruk'), after = fists.filter((t) => t.goal).length, held = cross.filter((t) => t.how === 'tuttu').length, wooden = all.filter((t) => t.wood < 3), slow = mid(fists.filter((t) => len(t.in) < 15).map((t) => len(t.off))), fast = mid(fists.filter((t) => len(t.in) > 18).map((t) => len(t.off)));
  ok('iki kalede aynı', share.every((x) => x > 0.42 && x < 0.58), `sol kalenin payı ${share.map((x) => (x * 100).toFixed(0)).join(' ')} %`); ok('ölçüm boş değil: son an, direkten dönen, yumruk', all.filter((t) => t.how === 'son an').length > 60 && wooden.length > 100 && fists.length > 300, `${all.filter((t) => t.how === 'son an').length}, ${wooden.length}, ${fists.length}`);
  ok('yumruk da tutmak da kalır, yumruk gol getirmez', fists.length > held * 0.3 && held > fists.length * 0.3 && after < fists.length * 0.1, `${held} tuttu, ${fists.length} yumruk, ardından ${after} gol`); ok('yumruğun hızı gelen topa bağlıdır', fast > slow + 1, `yavaş ortadan ${slow.toFixed(1)}, sertinden ${fast.toFixed(1)} m/s`);
}

console.log('\n3. Maçlar');
{
  const T: Touch[] = [], S = none(), M = 24;
  for (let m = 0; m < M; m++) { let i = 0; const s = new Sim({ half: 110, difficulty: [0.45, 0.76, 0.95][m % 3], seed: 5200 + m, human: false, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), w = new Watch(s, S, () => `maç ${m}, adım ${i}`); s.setPhase('kickoff'); for (; i < 40000 && s.phase !== 'full' && !s.so; i++) { w.step(); s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); } T.push(...w.touches); }
  report(`${M} maç`, T); judge(T, S);
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
