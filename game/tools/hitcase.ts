// node tools/hitcase.ts [match] [step] [no] - 1. the steps around one moment of a match of tools/reflex.ts, played exactly as it is played there: the ball, the man, and everything that is told
// 2. the same thing on purpose: hard shots off the turf that climb through a rival at the height of his chin, from near and from far, whichever way he looks. It only counts, there are no limits in here
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { impact } from '../src/game/strike.ts';
import { BTNS, newInput, type BtnName } from '../src/game/types.ts';

const [K, AT, NO] = [14, 12913, 17].map((x, i) => +(process.argv[2 + i] ?? x)), DT = 1 / 60, f = (x: number, w = 7) => x.toFixed(2).padStart(w);
const human = K % 2 === 0, s = new Sim({ half: 110, difficulty: [0.45, 0.76, 0.95][K % 3], seed: 153 + K, human }, [0.8, 0.8]), I = newInput(), b = s.ball, S = s as any; let r = 321 + K, t = 0, key: BtnName = 'pass', left = 0; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
s.setPhase('kickoff');
while (s.phase !== 'full' && !s.so && t++ < AT + 6) {
  if (human) { const c = s.ctrl; if (t % 20 === 0) { const a = b.owner === c ? Math.atan2(s.dir[0], -c.z * 0.03) : Math.atan2(b.x - c.x, b.z - c.z); I.mx = Math.sin(a); I.mz = Math.cos(a); I.sprint = rnd() < 0.7; } if (left <= 0 && rnd() < 0.03) { key = (['pass', 'lob', 'shoot', 'through'] as const)[Math.floor(rnd() * 4)]; left = 4 + Math.floor(rnd() * 24); } for (const q of BTNS) { const B = I[q], on = q === key && left > 0; B.pressed = on && !B.down; B.released = !on && B.down; B.down = on; B.t = on ? B.t + DT : 0; } left--; }
  s.step(DT, I); for (const q of BTNS) I[q].pressed = I[q].released = false;
  if (t > AT - 14) {
    const p = s.ps[NO], m = impact(b, p); console.log(`${t} ${s.phase} top ${f(b.x)}${f(b.y)}${f(b.z)} hız ${f(b.vx)}${f(b.vy)}${f(b.vz)} | görülen ${f(s.now - s.turnedAt, 5)} sahipsiz ${S.stray} sahibi ${b.owner?.id ?? '-'} son ${b.last?.id ?? '-'} (${b.lastTeam}) hedef ${b.target?.id ?? '-'} şut ${b.shot?.by.id ?? '-'}`);
    console.log(`      no ${p.id} takım ${p.team} ${p.state} t ${f(p.t, 5)} bekleme ${f(p.cool, 5)} yer ${f(p.x)}${f(p.z)} hız ${f(p.vx)}${f(p.vz)} yön ${f(p.face)} uzaklık ${f(Math.hypot(b.x - p.x, b.z - p.z), 5)} ${p.kick ? `vuruş ${p.kick.kind} at ${f(p.kick.at, 5)} bitti ${p.kick.done} plan ${f((p.kick as any).planned ?? -1)}` : ''} ${m ? `çarpma by ${f(m.by, 5)} t ${f(m.t * 60, 6)} mid ${f(m.mid * 60, 6)} out ${f(m.out * 60, 6)} kare` : 'gelmiyor'}`);
    for (const e of s.events) console.log(`      * ${e.e} ${'p' in e && e.p ? `no ${(e.p as any).id}` : ''} ${'kind' in e ? e.kind : ''}`);
  }
  s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.5) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
}

// ------------------------------------------------------------------ 2. on purpose
type End = 'gövde' | 'kafa' | 'içinden' | 'yanından'; interface Shot { end: End; /** seconds since the kick */ seen: number; in: number; out: number; got: boolean; shot: boolean }
/** `y` = how high it is when it is level with him, `off` = metres it comes beside the middle of him, `look` = radians he is turned away from it, `at` = metres from the middle of the pitch to him, towards his own goal */
function shoot(n: number, D: number, v: number, y: number, off: number, look: number, at: number): Shot {
  const S = new Sim({ half: 600, difficulty: 0.76, seed: 5000 + n, human: false }, [0.8, 0.8]), me = S.ps[9], man = S.ps[11 + 6], d = S.dir[0], B = S.ball, hyp = Math.hypot; for (const p of S.ps) p.off = p !== me && p !== man; S.setPhase('play'); S.set = null; S.now = 9;
  Object.assign(man, { x: d * at, z: 3, face: Math.atan2(-d, 0) + look, vx: 0, vz: 0, wx: 0, wz: 0 }); Object.assign(me, { x: d * (at - D - 0.5), z: 3 + off, face: Math.atan2(d, 0), cool: 1 }); S.putBall(d * (at - D), 3 + off); (S as any).launch(d * at, y, 3 + off, D / v);
  B.last = me; B.lastTeam = 0; B.shot = { by: me, t: 0, on: false, fine: false, dist: F.HX, pen: false }; S.lastShot = { by: me, t: S.now }; S.sinceKick = 0; S.turnedAt = S.now; S.events.length = 0; const t0 = S.now, r: Shot = { end: 'yanından', seen: 0, in: 0, out: 0, got: false, shot: false };
  for (let i = 0; i < 90; i++) {
    const X = B.x, Y = B.y, Z = B.z; r.in = hyp(B.vx, B.vy, B.vz); S.step(DT, newInput()); const e = S.events.find((e) => (e.e === 'block' || e.e === 'touch' || e.e === 'kick' || e.e === 'trap') && e.p === man); S.events.length = 0;
    if (e || B.owner === man) return { ...r, end: e?.e === 'block' ? 'gövde' : 'kafa', seen: S.now - t0, out: hyp(B.vx, B.vy, B.vz), got: B.owner === man, shot: B.shot?.by === man };
    const x = B.x - X, z = B.z - Z, u = Math.max(0, Math.min(1, ((man.x - X) * x + (man.z - Z) * z) / (x * x + z * z || 1))), h = Y + (B.y - Y) * u; if (h > 1 && h < 1.85 && hyp(X + x * u - man.x, Z + z * u - man.z) < 0.15) { r.end = 'içinden'; r.seen = S.now - t0; } if (B.x * d > at + 1.5) break;
  } return r;
}
console.log('\n2. Yerden yükselen sert şut, çene hizasında bir rakip (gövde / kafa / içinden / yanından)'); const got: Shot[] = []; let n = 0;
for (const [title, far, at] of [['ortada, 2-4 m öteden', [2, 3, 4], 0], ['ortada, 5-6 m', [5, 6], 0], ['ortada, 8-12 m', [8, 10, 12], 0], ['boş kalesinin önünde, 2-4 m', [2, 3, 4], F.HX - 6], ['boş kalesinin önünde, 5-6 m', [5, 6], F.HX - 6], ['boş kalesinin önünde, 8-12 m', [8, 10, 12], F.HX - 6]] as [string, number[], number][]) for (const [lo, hi] of [[1.3, 1.4], [1.4, 1.45], [1.45, 1.5], [1.5, 1.55], [1.55, 1.7]]) {
  const a: Shot[] = []; for (const D of far) for (const v of [18, 24, 30]) for (let k = 0; k < 5; k++) for (const off of [0, 0.08, -0.13]) for (const look of [0, 1.5, Math.PI]) a.push(shoot(n++, D, v, lo + ((k + 0.5) / 5) * (hi - lo), off, look, at)); got.push(...a);
  console.log(`  ${title.padEnd(30)}${lo.toFixed(2)}-${hi.toFixed(2)} m  ${(['gövde', 'kafa', 'içinden', 'yanından'] as End[]).map((e) => String(a.filter((r) => r.end === e).length).padStart(4)).join(' /')}`);
}
const soon = got.filter((r) => r.seen > 0 && r.seen <= 0.15 + 1e-6), hit = soon.filter((r) => r.end === 'gövde' || r.end === 'kafa'); console.log(`  0.15 s içinde değen ${hit.length}: hızlanan ${hit.filter((r) => r.out > r.in).length}, kontrol ${hit.filter((r) => r.got).length}, kendi şutu ${hit.filter((r) => r.shot).length}; içinden geçen ${soon.filter((r) => r.end === 'içinden').length}`);
