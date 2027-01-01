// node tools/corner.ts [8] - corners from the flag to the end of the move, played with the real buttons: whom does A, S, W or D find with which arrow and how long a press, who gets there first, and what comes of it?
// So many corners of each kind, spread over both sides, both ends, both flags and three levels. Side 0 plays against the computer; side 1 is the second person of two against each other, the first one lets go of his buttons.
// A look, not a verdict: rates out of a dozen corners say little. Only what has to hold every time is a limit; the exit code is 1 when one of them is broken.
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, N = Math.max(4, Number(process.argv[2]) || 8), LEVELS = [0.55, 0.76, 0.95], SEED = 7100;
/** steps after the kick in which a shot still belongs to the corner, and in which the others may break away; and the longest a corner is waited for */
const MOVE = 480, AFTER = 720, WAIT = 240;
/** arrows as seen from the flag: near and far = along the goal line, out = up the pitch, on = towards the line. `hold` = steps the button is down */
interface Kind { name: string; key?: BtnName; hold?: number; near?: number; out?: number; /** the one who has got it out there crosses it himself, a moment later */ cross?: boolean }
const KINDS: Kind[] = [
  { name: 'A dokun', key: 'lob', hold: 5 }, { name: 'A yarım bar', key: 'lob', hold: 21 }, { name: 'A dolu bar', key: 'lob', hold: 42 },
  { name: 'A + ön direk', key: 'lob', hold: 14, near: 1 }, { name: 'A + arka direk', key: 'lob', hold: 14, near: -1 }, { name: 'A + geri', key: 'lob', hold: 14, out: 1 },
  { name: 'S dokun', key: 'pass', hold: 5 }, { name: 'S, sonra A', key: 'pass', hold: 5, cross: true }, { name: 'S + geri', key: 'pass', hold: 14, out: 1 }, { name: 'W', key: 'through', hold: 14 }, { name: 'D', key: 'shoot', hold: 24 }, { name: 'bilgisayar' },
];
interface Move { zone: string; ring: number; got: number; first: string; gap: number; shot: number; on: number; goal: number; /** how, from where, how long after the corner, and who had got to it first */ scored: string; second: number; /** who has the second ball, and how far from the goal line */ who: string; /** they have carried or played it over halfway in the time */ counter: number; /** what has ended it */ end: string; /** mates around the one who has got it short, half a second later: within 15 m and with 2 m of grass */ help: number; short: boolean; /** the longest way anybody made in one step, m, and what he was doing */ jump: number; how: string; print: string }
const cost = [0, 0];

/** the n-th corner: side, end and flag take turns, eight of them have seen everything */
function stage(n: number, bot: boolean, seats?: Side[]) {
  const t = (n % 2) as Side, d = (n >> 1) % 2 ? -1 : 1, sg = (n + (n >> 1) + (n >> 2)) % 2 ? -1 : 1, by = bot ? ((1 - t) as Side) : t;      // the computer's corners: side 1 against a person, side 0 with nobody at the keyboard
  const S = new Sim({ half: 6000, difficulty: LEVELS[n % 3], seed: SEED + n * 31, human: !bot || !t, seats: seats ?? (bot || !t ? [0] : [0, 1]) }, [0.8, 0.8]), gx = (by ? -d : d) * F.HX; S.dir = [d, -d]; S.set = null; S.setPhase('play');
  for (const p of S.ps) { S.resetPl(p); [p.x, p.z] = S.anchor(p, gx * 0.8, sg * 20, p.team === by); } S.dead('corner', by, gx - Math.sign(gx) * 0.35, sg * (F.HZ - 0.35)); S.events.length = 0; return { S, by, sg, gx, d: Math.sign(gx) };
}
const press = (I: Input, k: BtnName, down: boolean) => { const b = I[k]; b.pressed = down && !b.down; b.released = !down && b.down; b.t = down ? b.t + DT : 0; b.down = down; };
const zone = (u: number, w: number, far: number) => (far < 17 ? 'kısa' : u > 14 ? 'yay' : u > 10 ? 'nokta' : w > 2 ? 'ön' : w < -3 ? 'arka' : 'orta');

function play(K: Kind, n: number): Move {
  const { S, by, sg, gx, d } = stage(n, !K.key), I = S.people.all.map(() => newInput()), me = K.key ? S.people.of(by)[0] : null, mine = me ? I[me.seat] : null, foe = 1 - by, M: Move = { zone: '-', ring: 0, got: 0, first: 'dışarı', gap: 0, shot: 0, on: 0, goal: 0, scored: '', second: -1, who: '', counter: 0, end: '', help: -1, short: false, jump: 0, how: '', print: '' };
  const at = S.ps.map((p) => [p.x, p.z]), log: string[] = [], shots = () => S.stats.shots[by]; let kicked = -1, waited = -1, ring: Pl | null = null, met = false, start = 0;
  for (let i = 0; i < WAIT + AFTER + 200; i++) {
    const s = S.set, ready = S.phase === 'setpiece' && s?.ready; if (mine) {
      if (ready && kicked < 0) { waited++; const go = 24 + (n * 7) % 30, down = waited >= go && waited < go + K.hold!; mine.mx = waited > go - 12 ? -(K.out ?? 0) * d : 0; mine.mz = waited > go - 12 ? (K.near ?? 0) * sg : 0; press(mine, K.key!, down); if (down) ring = me!.aimAt; }
      else if (kicked >= 0) { // and then somebody who wants to score: up for it in good time, and whatever lies at his feet in front of goal he strikes. The arrow picks a post
        const p = me!.man, own = S.ball.owner === p, dg = hyp(gx - p.x, p.z), b = mine.shoot, wide = !!K.cross && own && p.z * sg > 12; for (const k of ['lob', 'pass', 'through'] as const) press(mine, k, k === 'lob' && wide && p.ownT > 0.4 && p.ownT < 0.65); mine.mx = 0; mine.mz = n % 4 < 2 ? 1 : -1; press(mine, 'shoot', !wide && (b.down ? b.t < (own ? 0.3 : 0.12) : (me!.cue >= 0 && me!.cue < 0.26 + (n % 3) * 0.05) || (own && dg < 21 && p.ownT > 0.15))); if (!own && !b.down && S.ball.owner?.team !== by) mine.mz = 0; if (own && dg >= 21) { /* towards the penalty spot */ const x = gx - d * F.SPOT - p.x, l = hyp(x, p.z) || 1; mine.mx = x / l; mine.mz = -p.z / l; }
      }
    }
    const t0 = performance.now(), blink = S.phase === 'dead'; S.step(DT, I.length > 1 ? I : I[0]); cost[0] += performance.now() - t0; cost[1]++;
    const b = S.ball, u = (gx - b.x) * d, w = b.z * sg; if (!blink) S.ps.forEach((p, k) => { const l = hyp(p.x - at[k][0], p.z - at[k][1]); if (l > M.jump) { M.jump = l; M.how = `${p.state} ${p.clip}`; } }); S.ps.forEach((p, k) => { at[k][0] = p.x; at[k][1] = p.z; });
    for (const e of S.events) {
      if (e.e === 'kick' && kicked < 0) { kicked = i; start = shots(); M.short = e.kind === 'pass' && hyp(b.x - gx, b.z - sg * F.HZ) < 4 && !!b.target && hyp(b.target.x - gx, b.target.z - sg * F.HZ) < 17; if (!ring) ring = b.target; M.ring = +(b.target === ring); }
      if (e.e === 'goal' && e.team === by && i - kicked <= MOVE) { M.goal = 1; M.scored = `${e.own ? 'kendi kalesine' : e.how} ${e.dist.toFixed(0)} m, ${((i - kicked) * DT).toFixed(1)} sn, ilk ${M.first}`; }
    }
    S.events.length = 0; if (kicked < 0) { if (i > WAIT + 100) break; continue; } if (i - kicked <= MOVE) { M.shot = +(shots() > start || (K.key === 'shoot' && start > 0)); M.on = +(S.stats.on[by] > 0); } if (i - kicked > AFTER || S.phase !== 'play') break; if (i === kicked) continue;
    if (!met && b.last !== null && (b.owner || S.sinceKick < DT * 1.5)) { const p = b.owner ?? b.last; if (hyp(b.x - gx, b.z - sg * F.HZ) > 4) { met = true; M.first = !p.idx ? 'kaleci' : p.team === by ? 'biz' : 'rakip'; M.got = +(p === ring); M.zone = zone(u, w, hyp(b.x - gx, b.z - sg * F.HZ)); M.gap = ring ? S.space(ring.x, ring.z, foe) : 0; if (!b.owner && u < 34) M.second = -2; } }
    else if (met && M.second === -2 && (b.owner || S.sinceKick < DT * 1.5)) { /* he has it, or plays it as it comes */ const p = b.owner ?? b.last!; M.second = +(p.team === by); M.who = `${M.second ? 'biz' : 'rakip'} ${p.post} ${u < 10 ? '0-10' : u < 22 ? '10-22' : '22+'} m`; }
    if (M.short && M.help < 0 && b.owner?.team === by && b.owner.ownT > 0.5) M.help = S.mates(by).filter((q) => q !== b.owner && q.idx && hyp(q.x - b.x, q.z - b.z) < 15 && S.space(q.x, q.z, foe) > 2).length; if (met && b.owner?.team === foe && u > F.HX) M.counter = 1; if (i % 20 === 0) log.push(`${b.x.toFixed(3)},${b.z.toFixed(3)}`);
  }
  if (!met && kicked >= 0) M.zone = zone((gx - S.ball.x) * d, S.ball.z * sg, 99); M.end = S.phase === 'play' ? `oyunda, top ${(S.ball.owner?.team ?? S.ball.lastTeam) === by ? 'bizde' : 'rakipte'}` : S.phase === 'dead' ? `${S.set!.kind} ${S.set!.team === by ? 'biz' : 'rakip'}` : S.phase; M.print = log.join() + S.ps.map((p) => p.x.toFixed(4)).join(); return M;
}

/** two people on the side that has the corner, and one of the rivals: while the taker waits, runs up and the ball is on its way their men go where their arrows say, and nowhere else */
function free(n: number, seats: Side[]) {
  const { S, by, d } = stage(n, false, seats), I = S.people.all.map(() => newInput()); let off = 0, steps = 0, kicked = false; for (let i = 0; i < WAIT + 60; i++) {
    const s = S.set, k = s?.taker, ready = S.phase === 'setpiece' && s?.ready, cs = S.people.all.map((c) => c.man); S.people.all.forEach((c, j) => { const q = I[j]; if (c.man === k) { q.mx = q.mz = 0; press(q, 'lob', !!ready && S.phaseT > 0.5 && S.phaseT < 0.75); } else { press(q, 'lob', false); q.mx = c.team === by ? -d : 0; q.mz = c.team === by ? 0 : Math.sign(c.man.z) || 1; } });
    S.step(DT, I); kicked ||= S.events.some((e) => e.e === 'kick'); S.events.length = 0; if (!ready && !kicked) continue; if (kicked && (S.phase !== 'play' || S.rules.second === null)) break;      // second = nobody but the taker has touched it yet
    S.people.all.forEach((c, j) => { const p = c.man, q = I[j]; if (p !== cs[j] || p === k || p.state !== 'move' || S.ball.target === p || S.ball.owner || S.inter[p.team] === p || hyp(S.ball.x - p.x, S.ball.z - p.z) < 6 /* a loose ball at his feet: the help everybody gets */ || (!kicked && c.team !== by && hyp(p.x - s!.x, p.z - s!.z) < 11)) return; steps++; if (Math.abs(p.wx - q.mx) > 1e-6 || Math.abs(p.wz - q.mz) > 1e-6) off++; });
  }
  return [off, steps];
}

// ------------------------------------------------------------------ the whole look
const t0 = performance.now(), broken: string[] = [], check = (what: string, ok: boolean, is: string) => { console.log(`  ${ok ? 'tamam' : 'BOZUK'}  ${what.padEnd(58)} ${is}`); if (!ok) broken.push(what); }, res = new Map(KINDS.map((K) => [K.name, Array.from({ length: N }, (_, n) => play(K, n))])), all = [...res.values()].flat();
const pct = (L: Move[], f: (m: Move) => number | boolean) => (L.length ? Math.round((100 * L.reduce((a, m) => a + +f(m), 0)) / L.length) : 0), col = (v: number | string, n = 7) => String(v).padStart(n), mean = (L: number[]) => (L.length ? L.reduce((a, b) => a + b, 0) / L.length : 0), of = (name: string) => res.get(name)!;
console.log(`${N} korner, yüzde`.padEnd(18) + ['halka', 'hedef', 'biz', 'rakip', 'kaleci', 'şut', 'isabet', 'gol', '2.top', 'kontra', 'marke'].map((h) => col(h)).join('') + '   top nereye');
for (const [name, L] of res) {
  const Z = new Map<string, number>(); for (const m of L) Z.set(m.zone, (Z.get(m.zone) ?? 0) + 1); const second = L.filter((m) => m.second >= 0);
  console.log(name.padEnd(18) + [pct(L, (m) => m.ring), pct(L, (m) => m.got), pct(L, (m) => m.first === 'biz'), pct(L, (m) => m.first === 'rakip'), pct(L, (m) => m.first === 'kaleci'), pct(L, (m) => m.shot), pct(L, (m) => m.on), pct(L, (m) => m.goal), second.length ? `${second.filter((m) => m.second).length}/${second.length}` : '-', pct(L, (m) => m.counter), mean(L.map((m) => m.gap)).toFixed(1)].map((v) => col(v)).join('') + '   ' + [...Z].sort((a, b) => b[1] - a[1]).map(([z, k]) => `${z} ${k}`).join(', '));
}
const cross = [...res].filter(([k]) => k.startsWith('A')).flatMap(([, L]) => L), sides = [0, 1].map((t) => cross.filter((_, i) => i % N % 2 === t)), where = (name: string, z: string[]) => pct(of(name), (m) => z.includes(m.zone)), bot = of('bilgisayar'), short = all.filter((m) => m.short), second = all.filter((m) => m.second >= 0);
console.log(`\nbütün ortalar: ilk biz ${pct(cross, (m) => m.first === 'biz')}, kaleci ${pct(cross, (m) => m.first === 'kaleci')}, şut ${pct(cross, (m) => m.shot)}, gol ${pct(cross, (m) => m.goal)}, ilk topa vuruştan gol ${pct(cross.filter((m) => m.first === 'biz'), (m) => m.goal)}, seken top bizde ${pct(cross.filter((m) => m.second >= 0), (m) => m.second)}, rakip topla orta sahayı geçer ${pct(cross, (m) => m.counter)}\n0. ve 1. takım: ilk dokunan biz ${sides.map((L) => pct(L, (m) => m.first === 'biz')).join(' / ')}, şut ${sides.map((L) => pct(L, (m) => m.shot)).join(' / ')}, gol ${sides.map((L) => pct(L, (m) => m.goal)).join(' / ')}; bilgisayar kısa ${pct(bot, (m) => m.short)}; seken top bizde ${pct(second, (m) => m.second)}`);
{ const most = (L: string[]) => { const W = new Map<string, number>(); for (const k of L) W.set(k, (W.get(k) ?? 0) + 1); return [...W].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${v}`).join(', '); }; console.log(`ikinci top kimde: ${most(second.map((m) => m.who))}\nortalar nasıl biter: ${most(cross.map((m) => m.end))}\nkısalar nasıl biter: ${most(short.map((m) => m.end))}; kısa alanın çevresinde boş arkadaş ${mean(short.filter((m) => m.help >= 0).map((m) => m.help)).toFixed(1)}\ngoller: ${all.filter((m) => m.goal).map((m) => m.scored).join(' | ')}\n\nSINIRLAR`); }
check('ok ön direği gösterince top öne, arkayı gösterince arkaya', where('A + ön direk', ['ön']) >= 50 && where('A + arka direk', ['arka']) >= 50, `ön ${where('A + ön direk', ['ön'])}, arka ${where('A + arka direk', ['arka'])}`);
check('oksuz: dokunuş öne, dolu bar arkaya', where('A dokun', ['ön']) > where('A dolu bar', ['ön']) && where('A dolu bar', ['arka']) > where('A dokun', ['arka']), `ön ${where('A dokun', ['ön'])} -> ${where('A dolu bar', ['ön'])}, arka ${where('A dokun', ['arka'])} -> ${where('A dolu bar', ['arka'])}`);
check('S kısa gelene gider ve onda kalır', pct(of('S dokun'), (m) => m.short && m.got) >= 75, `${pct(of('S dokun'), (m) => m.short && m.got)}`); check('gösterilen adam kimse topu o alır: halka değişmez', all.every((m) => m.ring), `${pct(all, (m) => m.ring)}`);
check('garanti yok: her ortayı biz almayız, her orta şut olmaz', pct(cross, (m) => m.first === 'biz') < 85 && pct(cross, (m) => m.goal) <= 30, `ilk top ${pct(cross, (m) => m.first === 'biz')}, gol ${pct(cross, (m) => m.goal)}`); check('kimse sıçramaz: adımda en çok koşu 0.15 + omuz itişi 0.085 m', all.every((m) => m.jump < 0.24), all.sort((a, b) => b.jump - a.jump).slice(0, 3).map((m) => `${m.jump.toFixed(3)} ${m.how}`).join(', '));
{ const L = [0, 1, 2, 3].flatMap((n) => [free(n, [0, 0]), free(n, [0, 1]), free(n, [1, 1])]), off = L.reduce((a, l) => a + l[0], 0), n = L.reduce((a, l) => a + l[1], 0); check('iki kişi: oynanan adam yalnız kendi oklarıyla yürür', off === 0 && n > 200, `${n} adımda ${off} sapma`); }
check('aynı tohum aynı korneri verir', [0, 3, 7, KINDS.length - 1].every((k) => play(KINDS[k], 1).print === of(KINDS[k].name)[1].print), ''); console.log(`\nbir adım ${((1000 * cost[0]) / cost[1]).toFixed(1)} µs, ${((performance.now() - t0) / 1000).toFixed(1)} s, ${broken.length ? `${broken.length} sınır bozuk` : 'bütün sınırlar tamam'}`); process.exitCode = broken.length ? 1 : 0;
