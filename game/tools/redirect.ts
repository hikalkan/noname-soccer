// node tools/redirect.ts - a pass tapped before the ball is there: where did the arrow point with the button, where when the ball left the boot, and where did it go?
// 1. tapped for the own keeper, the arrow turned at different moments before the strike, at different distances from the own goal, all four mirrored ways
// 2. what must stay as it is: the pass back that is still wanted, the lay-off to a man behind and off he goes, the heel
// 3. given straight back to a man who runs on: the ball against the arrow, against him, and against the place where the two of them meet
// 4. whole matches: random keys that tap early and turn the arrow, and the passes of the computer; what proves for every ball to the own keeper that he was wanted (`proof`), next to the first measure. A ball they do not agree about is played again with one thing changed (`replay`), and real mistakes put into the same matches have to be found
// 5. the own keeper runs past him while the arrow stays what it is: who was meant, and where the first measure is wrong
// Everything goes through arrows and buttons. The same numbers every time; the exit code is 1 when a limit is broken.
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, DEG = 180 / Math.PI, TAP = 5, hyp = Math.hypot, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)); let bad = 0;
const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); };
const at = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * u)] ?? NaN, pc = (n: number, of: number) => `%${((100 * n) / (of || 1)).toFixed(0)}`, q3 = (a: number[], d = 0) => (a.length ? [0.5, 0.9, 1].map((u) => at(a, u).toFixed(d)).join(' / ') : '-');
const press = (I: Input, k: BtnName | '') => { for (const b of BTNS) { const q = I[b], on = b === k; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; } };
/** pitch angle, atan2(x, z), of `deg` degrees off the way to their goal; m = which way up and along */
type Way = readonly [1 | -1, 1 | -1]; const WAYS: Way[] = [[1, 1], [1, -1], [-1, 1], [-1, -1]], turn = (deg: number, [d, w]: Way) => Math.atan2(Math.cos(deg / DEG) * d, Math.sin(deg / DEG) * w);
const point = (I: Input, a: number | null) => { const c = (x: number) => (a === null || Math.abs(x) < 1e-9 ? 0 : x); I.mx = c(Math.sin(a ?? 0)); I.mz = c(Math.cos(a ?? 0)); };
const off = (a: number, b: number) => Math.abs(wrap(a - b)) * DEG;

/** how the ball left his boot; `step` = since it was sent to him, `home` = m/s towards his own goal */
interface Struck { to: Pl | null; step: number; way: number; v: number; home: number; first: boolean; heel: boolean; look: Look }
interface Scene { /** metres from the middle of the pitch, below 0 = in his own half */ u: number; m: Way; /** degrees: where the ball comes from, and how fast */ from: number; pace: number; /** the arrow in every step, degrees, null = none */ arrow: (i: number) => number | null; /** men stand that many degrees off the way to goal, `far` metres away */ men: number[]; far: number; /** the step in which the button goes down, else PRESS */ tap?: number; /** the own keeper runs past him: where on the pitch he is in every step */ passes?: (i: number) => [number, number]; /** he runs himself, degrees and m/s, and the ball is played into his way */ runs?: [number, number] }
/** the button goes down in this step; metres the ball has to roll, less when its sender stands nearer */
const PRESS = 3, BALL = 12.5;
/** What the arrow said in one step: `way` = where it points, `off` = degrees between it and the own keeper as he is seen from the man on the ball, null and NaN = no arrow is held; `turn` = how often it has been turned to another way by then; `clear` = nobody else of his stands nearer to him and nearer to the arrow. `by` = the man he plays, and where that one and the keeper are */
interface Look { step: number; way: number | null; off: number; turn: number; clear: boolean; by: number; man: Spot; gk: Spot }
type Spot = readonly [number, number];
/** A ball for the own keeper. `tap` = its button came up, `lock` = his leg was settled on the keeper, `boot` = it was struck; `left` = steps since the arrow first went to another way after the lock; `ringed` = from the lock to the boot the keeper had the ring;
 *  `ran` = in every step from the lock to the boot it was the same man, and he and the keeper got no further than they can run; `kept` = in every step from the tap until the arrow went to another way it was the same man and the same arrow on the keeper, or none */
interface Asked { tap: Look | null; lock: Look | null; boot: Look; left: number; ringed: boolean; ran: boolean; kept: boolean }
/** degrees off the arrow from which on he is not meant, as the first measure has it; steps before the strike from which on a turned arrow counts: section 1 shows that nothing goes to the keeper then */
const NEAR = 35, TURNED = 4;
/** m/s nobody gets past on his feet: the fastest step in eight whole matches, with a push in the back, was 10.8 */
const RUN = 11;
/** What proves that he wanted the keeper? boot = the arrow is on him at the strike. lock = it was when the leg was settled, on him and nobody else, he had the ring and the arrow has not been touched since: only the men have run. late = the same, but the arrow went on to the next step too late to count.
 *  tap = no arrow at all any more, and the last one, held with the button, was on him. free = that one was on him and nobody else and had been let go when the leg was settled, he had the ring, and the only other arrow since came too late to count: section 4 plays such a match again before it believes it. '' = nothing does */
const proof = ({ tap, lock, boot, left, ringed, ran, kept }: Asked): '' | 'boot' | 'lock' | 'late' | 'tap' | 'free' => {
  if (boot.off <= NEAR) return 'boot'; const settled = ringed && ran ? lock : null; if (settled && settled.off <= NEAR && settled.clear) { if (settled.turn === boot.turn) return 'lock'; if (left < TURNED) return 'late'; }
  if (!tap || !(tap.off <= NEAR)) return ''; if (boot.way === null) return tap.turn === boot.turn ? 'tap' : '';
  return settled && settled.way === null && settled.turn === tap.turn && boot.turn === tap.turn + 1 && left < TURNED && tap.clear && kept ? 'free' : '';
};
/** what is missing, for a ball nothing proves */
const lacks = ({ tap, lock, boot, left, ringed, ran, kept }: Asked) => ([
  [!lock, 'kilit kaydı yok'], [lock && lock.way === null, 'kilitte ok yok'], [lock && lock.off > NEAR, 'kilitte ok başka yerde'], [lock && lock.off <= NEAR && !lock.clear, 'kilitte okta daha yakın biri var'], [lock && !ringed, 'halka kalecide kalmadı'], [lock && !ran, 'biri koşmadan yer değiştirdi ya da adam değişti'], [left >= TURNED, `ok ${left} kare önce döndü, vuruş değişebilirdi`],
  [!tap, 'basış kaydı yok'], [tap && !(tap.off <= NEAR), 'basarken ok kalecide değil'], [tap && tap.off <= NEAR && !tap.clear, 'basarken okta daha yakın biri var'], [tap && boot.turn > tap.turn + 1, 'basıştan sonra ok birden çok kez döndü'], [tap && lock && lock.turn !== tap.turn, 'basış ile kilit arasında ok döndü'], [tap && !kept, 'basıştan sonra ok kaleciden ayrıldı'],
] as [unknown, string][]).filter(([on]) => on).map(([, why]) => why).join('; ');
const look = (s: Sim, p: Pl, a: number | null, step: number, turn: number): Look => { const gk = s.ps[0], to = (q: Pl) => off(a!, Math.atan2(q.x - p.x, q.z - p.z)), far = (q: Pl) => hyp(q.x - p.x, q.z - p.z); return { step, way: a, off: a === null ? NaN : to(gk), turn, clear: a !== null && !s.mates(p.team).some((q) => q !== p && q !== gk && q.state !== 'down' && far(q) < far(gk) && to(q) < to(gk)), by: p.idx, man: [p.x, p.z], gk: [gk.x, gk.z] }; };
/** these steps in a row are of one man, and neither he nor the keeper has jumped from one place to another */
const onFeet = (L: Look[]) => L.every((l, i) => { const o = L[i - 1], gone = (a: Spot, b: Spot) => hyp(a[0] - b[0], a[1] - b[1]) > RUN * DT; return !o || (l.by === o.by && !gone(l.man, o.man) && !gone(l.gk, o.gk)); });
/** the ball rolls to him, he taps S long before it is there; everybody else stands where he is told to until the ball is struck */
function play(c: Scene): { hit: Struck | null; men: Pl[]; gk: Pl; taken: Pl | null; /** the step in which his leg was settled on somebody and where he was then, whether that one had the ring until the strike, and what the arrow said after every step */ lock: number; spot: [number, number]; ringed: boolean; looks: Look[] } {
  const { u, m, tap = PRESS } = c, [d] = m, looks: Look[] = [], s = new Sim({ half: 6000, difficulty: 0.76, seed: 11, human: true }, [0.8, 0.8]), I = newInput(); s.dir = [d, -d as 1 | -1]; s.set = null; s.setPhase('play');
  for (const q of s.ps) { s.resetTo(q); q.off = !!q.idx; q.think = 1e9; } const p = s.ps[7], gk = s.ps[0], men = c.men.map((_, i) => s.ps[[1, 2, 3, 4, 5, 6, 8][i]]), stand = (q: Pl, x: number, z: number) => Object.assign(q, { off: false, state: 'move', x, z, vx: 0, vz: 0, cool: 0 });
  const a = turn(c.from, m); stand(p, u * d, 2 * m[1]); p.face = a; let i = 0;
  const put = () => { if (!c.passes) stand(gk, -47 * d, p.z); else { const [x, z] = c.passes(i), [x1, z1] = c.passes(i + 1); stand(gk, x, z); gk.vx = (x1 - x) / DT; gk.vz = (z1 - z) / DT; } c.men.forEach((deg, i) => stand(men[i], p.x + Math.sin(turn(deg, m)) * c.far, p.z + Math.cos(turn(deg, m)) * c.far)); for (const i of [1, 4]) stand(s.ps[11 + i], 48 * d, i === 1 ? -31 : 31); }; put();
  const L = Math.min(BALL, c.from === 180 ? 46 + u : 99, Math.min(...c.men.filter((deg) => deg === c.from).map(() => c.far - 1))); s.now = 5; s.sinceKick = 0; s.ball.owner = null; s.putBall(p.x + Math.sin(a) * L, p.z + Math.cos(a) * L); Object.assign(s.ball, { vx: -Math.sin(a) * c.pace, vz: -Math.cos(a) * c.pace, lastTeam: 0, target: p }); s.ctrl = p;
  if (c.runs) { const [deg, v] = c.runs, w = turn(deg, m), l = Math.min(L, (c.far - 1) / (1 + (v * Math.max(0, Math.cos((deg - c.from) / DEG))) / c.pace)) /* it starts on this side of the man who stands there */, T = l / c.pace; p.face = w; p.vx = Math.sin(w) * v; p.vz = Math.cos(w) * v; s.ball.x = p.x + Math.sin(a) * l + p.vx * T; s.ball.z = p.z + Math.cos(a) * l + p.vz * T; }
  let hit: Struck | null = null, plan: Pl['kick'] = null, lock = -1, spot: [number, number] = [p.x, p.z], ringed = true, held: number | null = null; const emit = s.emit.bind(s); s.emit = (e) => { emit(e); if (e.e === 'kick' && e.p === p && !hit) { const b = s.ball; hit = { to: b.target, step: i, way: Math.atan2(b.vx, b.vz), v: hyp(b.vx, b.vz), home: -b.vx * d, first: !!p.kick!.first, heel: !!p.kick!.heel, look: look(s, p, held, i, 0) }; } };
  for (; i < 260 && !(hit && s.ball.owner); i++) {
    const deg = c.arrow(i), way = held = deg === null ? null : turn(deg, m); point(I, hit ? null : way); press(I, i >= tap && i < tap + TAP ? 'pass' : ''); if (!hit) put(); s.step(DT, I); s.events.length = 0;
    if (p.kick !== plan) { plan = p.kick; ringed = true; if (plan && !hit) { lock = i; spot = [p.x, p.z]; } } else if (plan && !plan.done && s.me.aimAt !== plan.target) ringed = false; if (c.passes) { looks.push(look(s, p, way, i, 0)); if (!hit && s.ball.owner && s.ball.owner !== p) break; /* somebody was there before him */ }
  }
  return { hit, men, gk, taken: s.ball.owner, lock, spot, ringed, looks };
}

// ------------------------------------------------------------------ 1. tapped for the keeper
const KEYS = [0, 45, 90, 135, -135, -90, -45], HOMES = [-38, -30, -22], FROM = [[180, 13], [135, 13], [90, 12], [180, 17]] as const, AHEAD = [2, 4, 6, 9, 12, 18, 24];
console.log('1. KALECİYE ÖNCEDEN BASILAN S, OK SONRA DÖNÜYOR  (kendi kalesine 14-30 m, topun geldiği yön ve hız, dört ayna yönü; her okun ucunda biri duruyor)\n  ok vuruştan önce      an  kaleciye  okun adamına  okla açı° orta/%90/en çok   gelişine   gecikme sn orta/en çok');
{
  let kept = 0, asked = 0, late = 0, lost = 0, wrong = 0, sure = 0, away = 0; const angles: number[] = [], waits: number[] = [];
  for (const n of AHEAD) for (const via of [false, true]) { // `via` = two keys: for a moment the one is still down when the other one is already
    let k = 0, keeper = 0, right = 0, first = 0; const A: number[] = [], W: number[] = [];
    for (const u of HOMES) for (const [from, pace] of FROM) for (const m of WAYS) {
      const base = { u, m, from, pace, men: KEYS, far: 14 }, plain = play({ ...base, arrow: () => 180 }); if (!via && n === AHEAD[0]) { asked++; if (plain.hit?.to === plain.gk && plain.taken === plain.gk) kept++; } if (plain.hit?.to !== plain.gk) continue;
      for (const key of via ? [90, -90] : KEYS) {
        const t0 = plain.hit.step - n; if (t0 < PRESS + TAP) continue; const r = play({ ...base, arrow: (i) => (i < t0 ? 180 : via && i < t0 + 3 ? key * 1.5 : key) }), h = r.hit; k++; if (!h) { lost++; continue; }
        const man = r.men[KEYS.indexOf(key)]; if (h.to === r.gk) keeper++; if (h.to === man) right++; if (h.first) first++; if (h.to !== r.gk) { A.push(off(h.way, turn(key, m))); W.push((h.step - plain.hit.step) * DT); if (n - (via ? 3 : 0) >= 6 && Math.abs(key) <= 90 && h.home > 3) away++; }
      }
    }
    if (!k) continue; const now = n - (via ? 3 : 0) >= 6 /* steps for which the arrow says what it says in the end */; if (now) { sure += k; late += keeper; wrong += k - keeper - right; angles.push(...A); waits.push(...W); }
    console.log(`  ${(n * DT).toFixed(2)} sn${via ? ', iki tuşla' : '           '.slice(0, 11)} ${String(k).padStart(6)} ${pc(keeper, k).padStart(9)} ${pc(right, k).padStart(13)} ${q3(A).padStart(26)} ${pc(first, k).padStart(10)} ${`${at(W, 0.5).toFixed(2)} / ${at(W, 1).toFixed(2)}`.padStart(22)}`);
  }
  check('ok hâlâ kalecideyse pas kalecinin', kept === asked, `${kept}/${asked}`); check('0,1 sn ya da daha önce dönen okla top kaleciye gitmez', !late && sure > 1000, `${late}/${sure}`); check('okun yeni adamına gider', wrong <= sure * 0.02, `${sure - late - wrong}/${sure}`);
  check('ileri ya da yana dönen okla kendi kalesine yuvarlanmaz', !away, `${away}`); check('hiçbir basış yutulmaz', !lost, `${lost}`); check('top okun yönünde çıkar', at(angles, 1) <= 25, `${q3(angles)} derece`); check('gelişine olmuyorsa bir dokunuşla: bekletmez', at(waits, 1) < 0.75, `${q3(waits, 2)} sn`);
}

// ------------------------------------------------------------------ 2. what stays
console.log('\n2. AYNEN KALANLAR');
{
  const every = (f: (base: Omit<Scene, 'arrow'>, m: Way) => boolean | null, men: number[], far: number, homes = HOMES) => { let n = 0, k = 0; for (const u of homes) for (const [from, pace] of FROM) for (const m of WAYS) { const r = f({ u, m, from, pace, men, far }, m); if (r === null) continue; n++; if (r) k++; } return [k, n]; }, tell = (name: string, [k, n]: number[], least = 1) => check(name, n > 0 && k >= n * least, `${k}/${n}`);
  tell('oklar bırakıldı: kaleci yine alır', every((c) => { const r = play({ ...c, arrow: (i) => (i < PRESS + TAP + 2 ? 180 : null) }); return r.hit?.to === r.gk; }, KEYS, 14));
  tell('ok kaleciden 45 dereceden az ayrılmadan titrer: kaleci', every((c) => { const r = play({ ...c, arrow: (i) => 180 + (i % 2 ? 12 : -12) }); return r.hit?.to === r.gk; }, KEYS, 14));
  tell('arkadaki adama bırakıp hemen ileri dönen: yine ona', every((c) => { const t = play({ ...c, arrow: () => 180 }).hit!.step - 12, r = play({ ...c, arrow: (i) => (i < t ? 180 : 0) }); return r.hit?.to === r.men[0]; }, [180, 0], 8, [-20, 0, 20]));
  tell('arkadaki adama gelişine geri verme, ok değişmeden', every((c) => { const r = play({ ...c, arrow: () => 180 }); return r.hit?.to === r.men[0] && off(r.hit.way, turn(180, c.m)) < 25; }, [180, 0], 12, [-20, 0, 20]));
  tell('öne basıp geriye dönen, 0,2 sn: yine öndekine', every((c) => { const t = play({ ...c, arrow: () => 0 }).hit!.step - 12, r = play({ ...c, arrow: (i) => (i < t ? 0 : 180) }); return r.hit?.to === r.men[0]; }, [0, 90], 14));
  tell('önce ileri, vuruştan en az 0,5 sn önce kaleciye dönen ok: güncel istek, kaleci', every((c) => { const t = PRESS + TAP + 1, r = play({ ...c, arrow: (i) => (i < t ? 0 : 180) }); return r.hit && (!r.hit.first || r.hit.step - t < 30) ? null : r.hit?.to === r.gk; }, [0, 90], 14));
  /** the arrow is let go right after the tap, and another one comes so many steps before the strike: does `f` hold for the ball, next to the one without that arrow? */
  const back = (steps: number[], f: (r: ReturnType<typeof play>, plain: Struck) => boolean) => every((c) => { const free = (i: number) => (i < PRESS + TAP + 2 ? 180 : null), plain = play({ ...c, arrow: free }).hit!; return steps.every((n) => [0, 90, -90].every((key) => f(play({ ...c, arrow: (i) => (i < plain.step - n ? free(i) : key) }), plain))); }, KEYS, 14);
  tell(`ok bırakıldı, yenisi vuruştan 1-${TURNED - 1} kare önce geldi: aynı top aynı anda kalecinin`, back([1, 2, TURNED - 1], ({ hit, gk }, plain) => !!hit && hit.to === gk && hit.step === plain.step && hit.way === plain.way && hit.v === plain.v));
  tell(`ok bırakıldı, yenisi vuruştan ${TURNED}-12 kare önce geldi: kaleciye gitmez`, back([TURNED, 5, 6, 9, 12], ({ hit, gk }) => !!hit && hit.to !== gk));
  let heels = 0; for (const u of [-20, 0, 20]) for (const m of WAYS) { const r = play({ u, m, from: 0, pace: 13, men: [180], far: 5, arrow: () => 180 }); if (r.hit?.heel && r.hit.to === r.men[0]) heels++; } check('yakındaki arkaya topuk', heels === 12, `${heels}/12`);
}

// ------------------------------------------------------------------ 3. straight back to a man who runs on
console.log('\n3. GELİŞİNE GERİ VERME  (pası veren koşarken; ok ona en yakın tuş, basarken nerede duruyorsa)');
{
  interface Back { arrow: number; man: number; meets: number; before: number; got: boolean; retreat: number }
  /** the pass, the tap for the return and what becomes of it. `stands` = he who has passed does not run on */
  const wall = (seed: number, u: number, w: number, side: number, far: number, m: Way, stands: boolean): Back | null => {
    const [d] = m, s = new Sim({ half: 6000, difficulty: 0.76, seed, human: true, style: STYLES[seed % 5] }, [0.8, 0.8]), I = newInput(); s.dir = [d, -d as 1 | -1]; s.set = null; s.setPhase('play'); for (const p of s.ps) { s.resetTo(p); [p.x, p.z] = s.anchor(p, u * d, w * d, !p.team); }
    const a = s.nearest(0, u * d, w * d, 1), b = s.nearest(0, a.x + Math.sin(turn(side, m)) * far, a.z + Math.cos(turn(side, m)) * far, 1); if (a === b) return null; b.x = a.x + Math.sin(turn(side, m)) * far; b.z = a.z + Math.cos(turn(side, m)) * far; a.face = Math.atan2(b.x - a.x, b.z - a.z); b.face = a.face + Math.PI; for (const q of s.ps) if (q !== a && q !== b && Math.min(hyp(q.x - a.x, q.z - a.z), hyp(q.x - b.x, q.z - b.z)) < 5) q.z += q.z > a.z ? 6 : -6;
    s.now = 5; s.ball.lastTeam = 0; s.putBall(a.x + Math.sin(a.face) * 0.5, a.z + Math.cos(a.face) * 0.5); s.gain(a, true); s.ctrl = a; s.startKick(a, 'pass', 0.3, 0, 0, b);
    let sent = -1, before = NaN, key = 0, out: Back | null = null, x0 = 0, i = 0; const seen = () => Math.atan2(a.x - b.x, a.z - b.z), x = a.x, z = a.z; const emit = s.emit.bind(s); s.emit = (e) => { emit(e); if (e.e !== 'kick') return; if (e.p === a && sent < 0) sent = i; else if (e.p === b && !out && s.ball.target === a && b.kick!.first) { const l = Math.atan2(s.ball.vx, s.ball.vz); out = { arrow: off(l, key), man: off(l, seen()), meets: off(l, Math.atan2(a.tx - s.ball.x, a.tz - s.ball.z)), before, got: false, retreat: 0 }; x0 = a.x * d; } };
    for (; i < 300; i++) { const t = sent < 0 ? -1 : i - sent - 3; if (t === 0) { key = (Math.round(seen() / (Math.PI / 4)) * Math.PI) / 4; before = off(key, seen()); } point(I, t < 0 || out ? null : key); press(I, t >= 0 && t < TAP ? 'pass' : ''); if (stands && !out && sent >= 0) Object.assign(a, { x, z, vx: 0, vz: 0 }); s.step(DT, I); s.events.length = 0; const o = out as Back | null, h = s.ball.owner; if (o) { x0 = Math.max(x0, a.x * d); o.retreat = Math.max(o.retreat, x0 - a.x * d); if (h || s.phase !== 'play') { o.got = h === a; return o; } } else if (sent >= 0 && h && h !== a) return null; } return out;
  };
  const all = (stands: boolean) => { const L: Back[] = []; for (let n = 0; n < 3; n++) for (const u of [-20, -5, 10, 22]) for (const w of [-14, 0, 14]) for (const side of [0, 45, -45, 90, -90, 180]) for (const far of [9, 13]) for (const m of [WAYS[0], WAYS[3]]) { const r = wall(40 + n, u, w, side, far, m, stands); if (r) L.push(r); } return L; };
  const line = (name: string, L: Back[]) => console.log(`  ${name.padEnd(22)} ${String(L.length).padStart(4)}  okla ${q3(L.map((r) => r.arrow)).padEnd(14)} adamla ${q3(L.map((r) => r.man)).padEnd(14)} buluşma yeriyle ${q3(L.map((r) => r.meets), 1).padEnd(16)} aldı ${pc(L.filter((r) => r.got).length, L.length)}, top için geri dönüş ${q3(L.map((r) => r.retreat), 1)} m`);
  const still = all(true), runs = all(false), wide = runs.filter((r) => r.arrow > 25); line('duran', still); line('koşan', runs); line('koşan, okla 25° üstü', wide);
  check('duran adama: ok ile top arasında tuşun payından çok yok', at(still.map((r) => r.arrow), 0.95) <= 25, q3(still.map((r) => r.arrow))); check('koşana: top buluşma yerine çıkar', at(runs.map((r) => r.meets), 0.95) < 5, q3(runs.map((r) => r.meets), 1)); check('koşan adam onu alır', runs.filter((r) => r.got).length >= runs.length * 0.85, pc(runs.filter((r) => r.got).length, runs.length));
}

// ------------------------------------------------------------------ 4. whole matches
console.log('\n4. MAÇLAR');
{
  /** a ball he has struck: `to` = -1: for nobody */
  interface Ball { step: number; by: number; to: number; vx: number; vz: number }
  /** a ball of his for the own keeper; `old` = what the first measure calls wrong, `played` = what `replay` has found, and whether it speaks for him */
  interface Back extends Asked { seed: number; tick: number; kind: string; first: boolean; old: boolean; ball: Ball; played: [boolean, string][] }
  /** The same match again with one thing changed. `hand` = the arrow he holds in that step instead of `a`; `deaf` = the game does not hear of it and still gets `a`; `keeper` = puts the own keeper somewhere before that step; `end` = the last step */
  interface Twin { hand?: (step: number, a: number | null) => number | null; deaf?: boolean; keeper?: (step: number, gk: Pl) => void; end?: number }
  /** a person who taps early as often as he can, keeps the arrow for a while and turns it; or nobody at all */
  const match = (seed: number, human: boolean, { hand, deaf, keeper, end = Infinity }: Twin = {}) => {
    const s = new Sim({ half: 60, difficulty: 0.6, seed, human, style: STYLES[seed % 5] }, [0.8, 0.8]), I = newInput(), out = { n: 0, first: 0, keeper: 0, wrong: 0, meets: [] as number[], balls: [] as Ball[], backs: [] as Back[], strays: [] as string[] }; s.setPhase('kickoff');
    const gk = s.ps[0], trail: Look[] = [] /* after every step */; let way: number | null = null, turns = 0, gone = -1 /* the step in which the arrow has left the way it had at the lock */, him = s.ctrl, plan: Pl['kick'] = null, tap: Look | null = null, asked: Look | null = null /* the tap this kick has come from, not one he has added since */, lock: Look | null = null, ringed = true, loose = ''; let r = seed * 7919, left = 0, wait = 0, key: number | null = null, a: number | null = null, turned = 0, same = 0; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647), emit = s.emit.bind(s);
    /** has he meant the keeper all the way from this tap to the step before `end`? */
    const keeps = (t: Look, end: number) => trail.slice(t.step, end).every((l) => l.by === t.by && l.turn === t.turn && !(l.off > NEAR));
    s.emit = (e) => {
      emit(e); if (human && e.e === 'kick' && !e.p.team) { // every ball of his, whatever kind of a strike it was and whatever the referee says
        const k = e.p.kick!, mine = k === plan, name = `${seed}/${s.tick} ${e.kind}`, ball = { step: s.tick, by: e.p.idx, to: s.ball.target?.idx ?? -1, vx: s.ball.vx, vz: s.ball.vz }; out.balls.push(ball); loose = ''; if (s.ball.target !== gk) loose = name; else if (e.p !== gk && e.p !== him) out.strays.push(name);
        else if (e.p !== gk) { const boot = look(s, e.p, a, s.tick, turns), t = mine ? asked : tap, l = mine ? lock : null; out.backs.push({ seed, tick: s.tick, kind: e.kind, first: !!k.first, tap: t, lock: l, boot, left: gone < 0 ? NaN : s.tick - gone, ringed, ran: !!l && onFeet([...trail.slice(l.step, s.tick), boot]), kept: !!t && keeps(t, gone < 0 ? s.tick : gone), old: !!k.first && a !== null && same >= 7 && boot.off > NEAR, ball, played: [] }); }
      }
      if (e.e !== 'kick' || (e.kind !== 'pass' && e.kind !== 'through') || s.rules.direct || (human && e.p.team)) return; const b = s.ball, t = b.target; if (!t) return; out.n++; const k = e.p.kick!, l = Math.atan2(b.vx, b.vz); if (k.first) out.first++; if (!s.set && b.vy <= 0.5) out.meets.push(off(l, Math.atan2(t.tx - b.x, t.tz - b.z))); if (!t.idx) { out.keeper++; if (human && k.first && a !== null && same >= 7 && off(a, Math.atan2(t.x - e.p.x, t.z - e.p.z)) > 35) out.wrong++; }
    };
    for (let i = 0; i < 40000 && s.phase !== 'full' && !s.so && s.tick < end; i++) {
      if (human) { const p = s.ctrl, b = s.ball, coming = !b.owner && b.target === p, g = s.ps[0], held = ++same; wait--; if (coming && left <= 0 && wait < 0) { left = TAP; wait = 40; key = rnd() < 0.6 ? (Math.round(Math.atan2(g.x - p.x, g.z - p.z) / (Math.PI / 4)) * Math.PI) / 4 : (Math.floor(rnd() * 8) * Math.PI) / 4; turned = 6 + Math.floor(rnd() * 24); same = 0; } else if (--turned === 0 || (!coming && i % 30 === 0)) { key = rnd() < 0.85 ? (Math.floor(rnd() * 8) * Math.PI) / 4 : null; same = 0; } const was = a; a = hand ? hand(s.tick + 1, key) : key; if (hand) same = a === was ? held : 0; point(I, deaf ? key : a); press(I, left-- > 0 || (b.owner === p && i % 50 < TAP) ? 'pass' : ''); }
      if (a !== null && a !== way) { if (way !== null) { turns++; if (gone < 0) gone = s.tick + 1; } way = a; } him = s.ctrl; if (I.pass.released) tap = look(s, him, a, s.tick + 1, turns); keeper?.(s.tick + 1, gk); s.step(DT, I); s.events.length = 0;
      if (human) { const p = s.ctrl, k = p.kick; trail[s.tick] = look(s, p, a, s.tick, turns); if (k !== plan) { plan = k; asked = tap; ringed = k?.target === gk; gone = -1; lock = k && !k.done ? trail[s.tick] : null; } else if (k && !k.done && (k.target !== gk || s.me.aimAt !== gk)) ringed = false; const o = s.ball.owner; if (o && loose) { if (o === gk) out.strays.push(loose); loose = ''; } } if (s.phase === 'goal' && s.phaseT > 0.5) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    }
    return out;
  };
  const again = (c: Back, twin: Twin) => match(c.seed, true, { end: c.tick + 60, ...twin });
  /** straight away from the keeper; the step in which the button of this ball went down; he holds nothing but `way` from that step on; he holds it whenever he held an arrow since the button went down */
  const away = ({ boot: { man, gk } }: Back) => Math.atan2(man[0] - gk[0], man[1] - gk[1]), down = (c: Back) => (c.tap?.step ?? c.tick - 30) - TAP, from = (step: number, way: number | null) => (i: number, a: number | null) => (i < step ? a : way), tapped = (c: Back) => (i: number, a: number | null) => (i < down(c) || a === null ? a : away(c));
  /** What the record alone cannot show: would this ball have gone somewhere else if he had really turned the arrow in time, or had tapped for somebody else? And has an arrow that came too late changed anything about it? */
  const replay = (c: Back): Back['played'] => {
    const free = proof(c) === 'free', ball = (hand: Twin['hand']) => again(c, { hand }).balls.find((b) => b.by === c.boot.by && b.step >= (c.tap ?? c.lock!).step), other = (what: string, b?: Ball): [boolean, string] => [!!b && b.to !== 0, `${what} top ${!b ? 'hiç çıkmazdı' : !b.to ? 'yine kaleciye' : b.to < 0 ? 'boşa' : `${b.to} numaraya`}${b ? ' giderdi' : ''}`];
    const out = [other(`${free ? 'son ok' : 'ok ters yöne'} vuruştan ${TURNED} kare önce ${free ? 'gelse' : 'dönse'}`, ball(from(c.tick - TURNED, free ? c.boot.way : away(c)))), other('basarken ok ters yönde olsa', ball(tapped(c)))]; if (!free) return out;
    const b = ball(from(c.tick - c.left, null)), { step, to, vx, vz } = c.ball; return [...out, [!!b && b.step === step && b.to === to && b.vx === vx && b.vz === vz, 'son ok hiç gelmese aynı top aynı karede aynı hızla kaleciye giderdi']];
  };
  /** the record proves it, and nothing speaks against it when the match is played again */
  const wanted = (c: Back) => !!proof(c) && c.played.every(([ok]) => ok);
  for (const human of [true, false]) {
    const L = Array.from({ length: human ? 8 : 4 }, (_, i) => match(300 + i, human)), sum = (k: 'n' | 'first' | 'keeper' | 'wrong') => L.reduce((n, o) => n + o[k], 0), M = L.flatMap((o) => o.meets), name = human ? 'erken basan kişi' : 'bilgisayar', B = L.flatMap((o) => o.backs), olds = B.filter((c) => c.old); for (const c of B) if (proof(c) === 'free' || (c.old && proof(c))) c.played = replay(c);
    const open = olds.filter((c) => proof(c) !== 'lock' || !wanted(c)) /* what the first measure says against them stands */;
    console.log(`  ${name}: ${L.length} maç, ${sum('n')} pas, ${sum('first')} gelişine, ${sum('keeper')} kaleciye`); check(`${name}: top hedefin buluşma yerine çıkar`, at(M, 0.95) < 12, `${q3(M, 1)} derece`); if (human) check('ok başka yerdeyken gelişine kaleciye giden', !open.length && olds.length === sum('wrong') && sum('first') > 20, `${sum('wrong')}/${sum('first')}, kilitte istendiği kanıtlanmayan ${open.length}`);
    if (!human) continue; const strays = L.flatMap((o) => o.strays), PARTS = [['gelişine', B.filter((c) => c.first)], ['ayaktan', B.filter((c) => !c.first)]] as const, tell = (l: Look | null) => (!l ? '-' : Number.isNaN(l.off) ? 'ok yok' : `${l.off.toFixed(0)}°${l.clear ? '' : ' (net değil)'}`), says = (c: Back) => `maç ${c.seed} kare ${c.tick} ${c.kind}: ok kaleciden basarken ${tell(c.tap)}, kilitte ${tell(c.lock)}, vuruşta ${tell(c.boot)}${c.left >= 0 ? `, ok vuruştan ${c.left} kare önce döndü` : ''}${c.ringed ? '' : ', halka onda kalmadı'}${proof(c) ? '' : `\n           neden kanıtsız: ${lacks(c)}`}${c.played.map(([ok, what]) => `\n           ${ok ? 'kanıt' : 'KANIT YOK'}: ${what}`).join('')}`;
    console.log(`  kaleciye niyetin kanıtı    top  vuruşta ok onda  kilitte onda, ok aynı  ok son ${TURNED - 1} karede döndü  ok bırakılmış, basarken onda  bırakılmış, yenisi son ${TURNED - 1} karede  KANITSIZ`); for (const [n, C] of PARTS) console.log(`  ${n.padEnd(22)} ${String(C.length).padStart(7)} ${(['boot', 'lock', 'late', 'tap', 'free', ''] as const).map((w, i) => String(C.filter((c) => (wanted(c) ? proof(c) : '') === w).length).padStart([16, 23, 25, 29, 33, 9][i])).join(' ')}`);
    const frees = B.filter((c) => proof(c) === 'free'); console.log(`  önceki kanıt tanımıyla kanıtsız: ${PARTS.map(([n, C]) => `${n} ${C.filter((c) => ['', 'free'].includes(proof(c))).length}/${C.length}`).join(', ')}${frees.map((c) => `\n    ${wanted(c) ? 'ölçüm hatası, istenmiş' : 'YANLIŞ TOP'}  ${says(c)}`).join('')}`);
    console.log(`  eski tanımın yanlış saydığı ${olds.length} top${olds.map((c) => `\n    ${open.includes(c) ? 'YANLIŞ TOP' : 'ölçüm hatası, istenmiş'}  ${says(c)}`).join('')}`); check('eski tanım ile kayıt aynı topları görür', olds.length === sum('wrong'), `${olds.length}/${sum('wrong')}`);
    for (const [n, C] of PARTS) { const X = C.filter((c) => !wanted(c)); check(`${n} kaleciye giden her top kaleciye istenmiş`, !X.length && C.length > 20, `${X.length}/${C.length}`); for (const c of X) console.log(`         ${says(c)}`); }
    /** real mistakes: from the step `since` on every one of these arrows points away from the keeper, the game does not hear of it and gives him the ball all the same. How the measures see that */
    const missed = (since: (c: Back) => number) => L.flatMap((o, i) => { const C = o.backs.filter(wanted), on = (step: number) => C.find((c) => step >= since(c) && step <= c.tick); return match(300 + i, true, { deaf: true, hand: (step, a) => { const c = on(step); return c ? away(c) : a; } }).backs.filter((b) => on(b.tick)); }), sees = (name: string, C: Back[], also = '') => { const n = C.filter((c) => !proof(c)).length; check(name, n === C.length && n === B.filter(wanted).length && n > 20, `${n}/${C.length}${also}`); };
    sees(`ölçü kör değil: ok vuruştan ${TURNED} kare önce gerçekten dönse ve oyun duymasa yanlış sayar`, missed((c) => c.tick - TURNED)); const others = missed(down), firsts = others.filter((c) => c.first); sees('ölçü kör değil: basarken ok gerçekten başka yerde olsa ve oyun duymasa yanlış sayar', others, `, eski tanım gelişine ${firsts.filter((c) => c.old).length}/${firsts.length}`);
    for (const c of [...olds, ...frees].filter(wanted)) { // the same with the very balls the measures do not agree about, and with the keeper standing where he was at the lock
      const lock = c.lock!, free = proof(c) === 'free', [mx, mz] = c.boot.man, D = hyp(c.boot.gk[0] - mx, c.boot.gk[1] - mz), side = away(c) + Math.PI / 2, ball = (twin: Twin) => again(c, twin).backs.find((b) => b.boot.by === c.boot.by && b.tick >= lock.step), put = (g: Pl, x: number, z: number) => Object.assign(g, { x, z, vx: 0, vz: 0 }), still = (step: number, g: Pl) => { if (step > lock.step) put(g, ...lock.gk); };
      const faults: [string, Twin][] = [['kaleci kilitten beri durur, ok kilitten sonra döner', { deaf: true, keeper: still, hand: from(lock.step + 1, away(c)) }], [`${free ? 'son ok' : 'ok ters yöne'} vuruştan ${TURNED} kare önce ${free ? 'gelir' : 'döner'}`, { deaf: true, hand: from(c.tick - TURNED, free ? c.boot.way : away(c)) }], ['basarken ok ters yöndedir', { deaf: true, hand: tapped(c) }],
        free ? ['basış ile kilit arasında ok başka yere uğrar', { deaf: true, hand: (i, a) => (i >= lock.step - TAP && i < lock.step ? away(c) : a) }] : ['kaleci koşmadan yana sıçrar', { keeper: (step, g) => { if (step === c.tick - 2) put(g, mx + Math.sin(side) * D, mz + Math.cos(side) * D); } }]];
      const rest = ball({ keeper: still }), R = faults.map(([what, twin]) => { const b = ball(twin); return { what, b, ok: !!b && !proof(b) }; }); check(`maç ${c.seed} kare ${c.tick}: aynı topta gerçek hata yanlış sayılır, kaleci yalnız dursa sayılmaz`, R.every((r) => r.ok) && !!rest && !!proof(rest), `${R.filter((r) => r.ok).length}/${R.length}`);
      console.log(`         kaleci kilitten beri durur, ok aynı: vuruşta ${tell(rest?.boot ?? null)}, ${rest && proof(rest) ? 'istenmiş' : 'YANLIŞ SAYILDI'}${rest?.old ? ', eski tanım itiraz eder' : ''}`); for (const { what, b, ok } of R) console.log(`         ${what}: ${b ? `vuruşta ${tell(b.boot)}, ${ok ? `yanlış sayılır (${lacks(b)})` : 'KAÇTI'}${b.old ? ', eski tanım da itiraz eder' : ''}` : 'TOP KALECİYE GİTMEDİ'}`);
    }
    const sure = B.filter(wanted), seen = sure.filter((c) => !proof({ ...c, boot: { ...c.boot, off: 180, turn: c.boot.turn + 1 }, left: TURNED })); check('ölçü kör değil: aynı topta ok kilitten sonra dönse yanlış sayar', seen.length === sure.length && sure.length > 20, `${seen.length}/${sure.length}`); console.log(`  bilgi: başkasına ya da boşa vurulup kendi kalecisinde biten ${strays.length}: ${strays.join(', ')}`);
  }
}

// ------------------------------------------------------------------ 5. the keeper runs past him
console.log('\n5. KALECİ YANINDAN GEÇERKEN  (ok hiç değişmez; kaleci düz koşar, 2,7-6 m yakınından geçer, o da duruyor ya da 5 m/s koşuyor)');
{
  /** arrow, and where the ball comes from: he can strike it first time */ const LINES = [[180, 90], [180, -90], [180, 135], [135, 90], [135, 45], [90, 0]] as const; /** `mate` = somebody else stands on the arrow, `ball` = degrees between the arrow and the way the ball took; from the tap to the strike the arrow never was at the keeper, or always, and then within a key's own share */
  interface Case { name: string; pace: number; hit: Struck; his: boolean; asked: Asked; old: boolean; never: boolean; on: boolean; mate: boolean; ball: number }
  const all: Case[] = []; const none: string[] = []; let his1st = 0 /* the keeper stood in its way and had the ball before him */;
  const beside = ([x, z]: readonly [number, number], deg: number, far: number, m: Way): [number, number] => [x + Math.sin(turn(deg, m)) * far, z + Math.cos(turn(deg, m)) * far];
  for (const mate of [false, true]) for (const [arrow, from] of LINES) for (const m of [WAYS[0], WAYS[3]]) for (const D of [2.7, 4, 6]) for (const own of [-5, 0, 5]) {
    const base: Scene = { u: -30, m, from, pace: 12, arrow: () => arrow, men: mate ? [arrow, ...KEYS.filter((k) => k !== arrow && k !== (arrow === 180 ? 0 : 180))] : KEYS.filter((k) => k !== arrow), far: 14, runs: own ? [arrow + 90 * Math.sign(own), Math.abs(own)] : undefined }, plain = play({ ...base, passes: () => beside([-30 * m[0], 2 * m[1]], arrow, D + 2, m) }); if (plain.lock < 0) { if (plain.taken === plain.gk) his1st++; else none.push(`ok ${arrow}, top ${from}, kendi koşusu ${own} m/s, duran kaleci ${D + 2} m`); continue; }
    for (const v of [-7, -3.5, 0, 3.5, 7]) for (const at of [-65, -25, -12, 0, 12, 25, 65]) for (const wait of [6, 16]) {
      const tap = plain.lock - wait - TAP, near = beside(plain.spot, arrow + at, D, m); if (tap < 0) continue; const r = play({ ...base, tap, passes: (i) => beside(near, arrow + at + 90, v * DT * (i - plain.lock), m) }), h = r.hit; if (!h || r.lock < 0) { if (!h && r.taken === r.gk) his1st++; else none.push(`ok ${arrow}${mate ? ' (birinde)' : ''}, top ${from}, kendi koşusu ${own} m/s, kaleci ${D} m, ${v} m/s, ${at}°, basış ${tap}: kilit ${r.lock}, vuruş ${h?.step ?? '-'}${h?.first ? ' gelişine' : ''}, ${r.looks.length} kare, top sonunda ${r.taken ? `${r.taken.team ? 'rakip' : 'biz'}${r.taken.idx}` : 'boş'}`); continue; }
      const L = r.looks, asked = { tap: L[tap + TAP], lock: L[r.lock], boot: h.look, left: NaN, ringed: r.ringed, ran: onFeet([...L.slice(r.lock, h.step), h.look]), kept: false }, seen = [...L.slice(tap, h.step), h.look];
      all.push({ name: `ok ${arrow}${mate ? ' (birinde)' : ''}, top ${from}, ayna ${m.join('/')}, kendi koşusu ${own} m/s, kaleci ${D} m, ${v} m/s, ${at}°, basış ${wait}`, pace: v, hit: h, his: h.to === r.gk, asked, old: h.first && h.look.off > NEAR, never: seen.every((l) => l.off > NEAR), on: seen.every((l) => l.off <= 22.5), mate, ball: off(h.way, turn(arrow, m)) });
    }
  }
  const his = all.filter((c) => c.his), wrong = his.filter((c) => !proof(c.asked)), drift = his.filter((c) => c.old && proof(c.asked) === 'lock'), never = all.filter((c) => c.never && c.mate), sure = all.filter((c) => c.on && !c.mate), other = sure.filter((c) => !c.his), pct = (C: Case[], n: number) => String(C.length).padStart(n);
  const some = (C: Case[]) => { for (const c of C.filter((_, i) => i % Math.ceil(C.length / 3) === 0)) console.log(`         ${c.name}: ok kaleciden basarken ${c.asked.tap!.off.toFixed(0)}°, kilitte ${c.asked.lock!.off.toFixed(0)}°, ${c.hit.step - c.asked.lock!.step} kare sonra vuruşta ${c.asked.boot.off.toFixed(0)}°; top oktan ${c.ball.toFixed(0)}° yana çıktı`); };
  console.log(`  ${all.length} pas; ${his1st} kez kaleci yoldaki topu ondan önce aldı, ${none.length} kez pas hiç çıkmadı\n  kalecinin hızı      pas  kaleciye  eski tanımla yanlış  ölçüm hatası  KANITSIZ  ok hep onda, top başkasına`); for (const v of [0, 3.5, 7]) { const of = (C: Case[]) => C.filter((c) => Math.abs(c.pace) === v); console.log(`  ${`${v} m/s`.padEnd(14)} ${pct(of(all), 7)} ${pct(of(his), 9)} ${pct(of(his).filter((c) => c.old), 20)} ${pct(of(drift), 13)} ${pct(of(wrong), 9)} ${pct(of(other), 27)}`); }
  check('eski tanımın ölçüm hatası burada canlanır: ok kilitte onda ve hiç değişmedi, yalnız adamlar yürüdü', drift.length > 20, `${drift.length}`); some(drift);
  check('hiçbir basış yutulmaz', !none.length, `${none.length}`); for (const n of none.filter((_, i) => i % Math.ceil(none.length / 6) === 0)) console.log(`         ${n}`); check('kaleciye giden her top kaleciye istenmiş', !wrong.length && his.length > 1000, `${wrong.length}/${his.length}`); some(wrong);
  check('okta başkası dururken okun hiç göstermediği kaleciye gitmez', never.length > 500 && !never.some((c) => c.his), `${never.filter((c) => c.his).length}/${never.length}`);
  check('bilerek: ok basıştan vuruşa kalecideyken ve okta başkası yokken pas ona gider', !other.length && sure.length > 500, `${sure.length - other.length}/${sure.length}`); some(other);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
