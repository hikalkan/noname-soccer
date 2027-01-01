// node tools/ringprobe.ts [96] - the through ball from the corner flag: is the man under the ring the one who gets it? The corners of tools/corner.ts, only up to the kick, with every arrow and several lengths of the press.
// `ring` is read as in tools/corner.ts, before the last step of the press. Without an arrow it has to be right for every length, so four times as many corners are looked at with a full bar as well: there the ring may not come back to a nearer man.
// With an arrow a longer press means somebody further away: those moves are counted, not judged. An arrow that is turned while the button is down has to move the ring. The exit code is 1 when one of these is broken.
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, N = Number(process.argv[2]) || 96, HOLDS = [5, 9, 14, 20, 30, 42], LEVELS = [0.55, 0.76, 0.95], SEED = 7100, hyp = Math.hypot;
/** as in tools/corner.ts: near = towards the flag's own post, out = up the pitch. `turn` = the step of the press from which the arrow is there */
interface Arrow { name: string; near: number; out: number; turn?: number }
const ARROWS: Arrow[] = [{ name: 'oksuz', near: 0, out: 0 }, { name: 'ön direk', near: 1, out: 0 }, { name: 'arka direk', near: -1, out: 0 }, { name: 'geri', near: 0, out: 1 }, { name: 'geri + arka', near: -1, out: 1 }];

function play(n: number, hold: number, { near, out, turn }: Arrow) {
  const t = (n % 2) as Side, d = (n >> 1) % 2 ? -1 : 1, sg = (n + (n >> 1) + (n >> 2)) % 2 ? -1 : 1, S = new Sim({ half: 6000, difficulty: LEVELS[n % 3], seed: SEED + n * 31, human: true, seats: t ? [0, 1] : [0] }, [0.8, 0.8]), gx = (t ? -d : d) * F.HX, dx = Math.sign(gx);
  S.dir = [d, -d]; S.set = null; S.setPhase('play'); for (const p of S.ps) { S.resetPl(p); [p.x, p.z] = S.anchor(p, gx * 0.8, sg * 20, p.team === t); } S.dead('corner', t, gx - dx * 0.35, sg * (F.HZ - 0.35)); S.events.length = 0;
  const I = S.people.all.map(() => newInput()), me = S.people.of(t)[0], q = I[me.seat], b = q.through, go = 24 + (n * 7) % 30, far = (p: Pl) => hyp(p.x - S.ball.x, p.z - S.ball.z), name = (p: Pl | null) => (p ? `${p.post}${p.idx}${p === S.corner.short ? ' kısa' : ''} ${far(p).toFixed(0)} m` : '-');
  let waited = -1, ring: Pl | null = null, first: Pl | null = null, last: Pl | null = null, kicked = false; const moves: { back: boolean; what: string }[] = [];
  for (let i = 0; i < 600 && !kicked; i++) {
    let down = false; if (S.phase === 'setpiece' && S.set?.ready) { waited++; down = waited >= go && waited < go + hold; const on = waited >= (turn === undefined ? go - 11 : go + turn); q.mx = on ? -out * dx : 0; q.mz = on ? near * sg : 0; }
    b.pressed = down && !b.down; b.released = !down && b.down; b.t = down ? b.t + DT : 0; b.down = down; if (down) ring = me.aimAt; S.step(DT, I.length > 1 ? I : I[0]);
    if (down) { const a = me.aimAt; first ??= a; if (last && a && a !== last) moves.push({ back: far(a) < far(last), what: `${waited - go + 1}. adım ${name(last)} -> ${name(a)}` }); last = a; }
    kicked = S.events.some((e) => e.e === 'kick'); S.events.length = 0;
  }
  return { wrong: !kicked || S.ball.target !== ring, what: `halka ${name(ring)}, top ${name(S.ball.target)}; ${moves.map((m) => m.what).join(', ')}`, moves, turned: first !== ring, short: S.ball.target === S.corner.short };
}

let bad = 0; const fail = (what: string) => { bad++; console.log(`  BOZUK ${what}`); }, corners = (many: number, hold: number, a: Arrow) => Array.from({ length: many }, (_, n) => play(n, hold, a));
for (const a of ARROWS) {
  const all = HOLDS.map((h) => corners(N, h, a)), moves = all[HOLDS.length - 1].flatMap((r) => r.moves);
  console.log(`${a.name.padEnd(12)} yanlış ${HOLDS.map((h, i) => `${h} adım ${all[i].filter((r) => r.wrong).length}`).join(', ')}; dolu barda halka ${moves.filter((m) => m.back).length} kez yakına, ${moves.filter((m) => !m.back).length} kez uzağa; 14 adımda kısaya ${all[2].filter((r) => r.short).length}`);
  all.forEach((L, i) => L.forEach((r, n) => { if (r.wrong) fail(`n=${n}, ${HOLDS[i]} adım: ${r.what}`); }));
}
const full = corners(4 * N, 42, ARROWS[0]); console.log(`oksuz dolu bar, ${4 * N} korner: halka ${full.reduce((s, r) => s + r.moves.length, 0)} kez gezdi`); full.forEach((r, n) => { if (r.wrong || r.moves.some((m) => m.back)) fail(`n=${n}: ${r.what}`); });
const turns = [{ name: 'geri', near: 0, out: 1, turn: 6 }, { name: 'ön direk', near: 1, out: 0, turn: 6 }].map((a) => { const L = corners(N, 20, a); L.forEach((r, n) => { if (r.wrong) fail(`dönen ok ${a.name} n=${n}: ${r.what}`); }); return { name: a.name, moved: L.filter((r) => r.turned).length }; });
console.log(`basılıyken çevrilen ok halkayı taşır: ${turns.map((x) => `${x.name} ${x.moved}/${N}`).join(', ')}`); if (turns.every((x) => !x.moved)) fail('çevrilen ok halkayı taşımıyor');
console.log(bad ? `${bad} yanlış` : 'halka hep doğru'); process.exitCode = bad ? 1 : 0;
