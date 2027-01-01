// node tools/refview.ts - ölü topta hakem: barajlı frikikte topla kale arasındaki koridora giriyor mu, vuranın arkasındaki kadrajda topu ya da kaleyi örtüyor mu, nerede bekliyor, oyuna nasıl dönüyor; sonra maçların içinde bütün duran toplar
import { Controls } from '../src/core/input.ts';
import { lerp, Rng, smooth } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';

const DT = 1 / 60, T0 = Date.now(), dice = new Rng(5); Math.random = () => dice.next();
let bad = 0; const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); };
const on: Record<string, (e: unknown) => void> = {}; Object.assign(globalThis, { addEventListener: (t: string, f: (e: unknown) => void) => { on[t] = f; } }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [] }, configurable: true });
const key = (code: string, down: boolean) => on[down ? 'keydown' : 'keyup']({ code, repeat: false, preventDefault() {} });

// ------------------------------------------------------------------ what is measured
interface Spot { x: number; z: number }
/** a body: half as wide as his shoulders, and as high as his head */
const BODY = 0.35, HEAD = 1.9;
/** metres from him to the ways from the ball to both posts, below 0 = he stands between them. Behind the ball it is how far away that is */
function beside(r: Spot, s: Spot, gx: number): number {
  const dx = gx - s.x; if ((r.x - s.x) * dx <= 0) return Math.hypot(r.x - s.x, r.z - s.z);
  const post = (e: number) => { const dz = e * F.GW - s.z; return (e * Math.sign(dx) * ((r.z - s.z) * dx - (r.x - s.x) * dz)) / Math.hypot(dx, dz); }; return Math.max(post(1), post(-1));
}
/** the lens behind the ball, `behind` in director.ts, `t` seconds after the strike, and the point it looks at; half as wide as its picture is, one metre away */
const eye = (s: Spot, gx: number, t: number) => { const l = Math.hypot(gx - s.x, s.z), ux = (gx - s.x) / l, uz = -s.z / l, k = 2 * smooth(0, 1.6, t) - 7.6; return { x: s.x + ux * k - uz * 1.5, y: 2.35, z: s.z + uz * k + ux * 1.5, ax: s.x + ux * l * 0.55, az: s.z + uz * l * 0.55 }; }, WIDE = Math.tan((18.5 * Math.PI) / 180) * (16 / 9);
type Eye = ReturnType<typeof eye>;
const covers = (e: Eye, r: Spot, x: number, y: number, z: number) => { const dx = x - e.x, dz = z - e.z, L = dx * dx + dz * dz, u = ((r.x - e.x) * dx + (r.z - e.z) * dz) / L; return u > 0 && u < 1 && Math.abs((r.x - e.x) * dz - (r.z - e.z) * dx) / Math.sqrt(L) < BODY && lerp(e.y, y, u) < HEAD; };
/** he hides some of the goal */
const goal = (e: Eye, r: Spot, gx: number) => { for (let i = 0; i <= 20; i++) if (covers(e, r, gx, 1, lerp(-F.GW, F.GW, i / 20))) return true; return false; };
const inside = (e: Eye, r: Spot) => { const a = Math.atan2(e.ax - e.x, e.az - e.z), dx = r.x - e.x, dz = r.z - e.z, f = dx * Math.sin(a) + dz * Math.cos(a); return f > 0 && Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) / f < WIDE; };
/** nobody of the wall between him and that point */
const clear = (men: Spot[], r: Spot, x: number, z: number) => men.every((p) => { const dx = x - r.x, dz = z - r.z, L = dx * dx + dz * dz, u = ((p.x - r.x) * dx + (p.z - r.z) * dz) / L; return u < 0 || u > 1 || Math.abs((p.x - r.x) * dz - (p.z - r.z) * dx) / Math.sqrt(L) > 0.3; });

// ------------------------------------------------------------------ one free kick
interface Plan { m: number; side: number; /** seconds from the whistle to the button */ wait: number; seed: number; flip: boolean; cross: boolean; way: number; /** two people against each other, the second one takes it */ versus: boolean }
interface Seen {
  /** steps in the corridor: before the kick, at it, until somebody has met the ball, and in the 3 s after the kick when somebody has */ before: number; kick: number; flight: number; back: number;
  /** steps in which he hides ball or goal: before the kick, at it, and in the 1.5 s after it before and after somebody has met the ball */ dark: number; hidden: number; veil: number; late: number; /** share of the time before the kick in which he is in the picture at all */ shown: number;
  /** metres to the corridor at the kick, to the nearest player while he waits, and from his place to where the kick finds him */ gap: number; near: number; moved: number; /** m/s, and m/s2 until somebody has met the ball and after that */ top: number; pull: number; turn: number; sees: boolean; hit: boolean;
}
const DEALT = ['save', 'block', 'post', 'goal', 'miss', 'touch', 'trap', 'kick', 'infringe', 'offside'];

function kick(p: Plan): Seen {
  const t = p.versus ? 1 : 0, S = new Sim({ half: 600, difficulty: 0.76, seed: p.seed, human: true, seats: p.versus ? [0, 1] : [0] }, [0.8, 0.8]), C = new Controls(), none = newInput(); if (p.flip) S.dir = [-1, 1]; const d = S.dir[t], gx = S.goalX(t), r = S.refs[0], b = S.ball;
  const step = () => { const I = C.poll(DT); S.events.length = 0; S.step(DT, S.people.all.map((c) => (c.team === t ? I : none))); C.used(); };
  S.phase = 'play'; S.phaseT = 5; S.time = 100; S.dead('freekick', t, gx - d * Math.sqrt(p.m * p.m - p.side * p.side), p.side * d, 'foul'); while (S.phase !== 'setpiece') step();
  const s = S.set!, men = s.wall?.men ?? [], x0 = r.x, z0 = r.z, o: Seen = { before: 0, kick: 0, flight: 0, back: 0, dark: 0, hidden: 0, veil: 0, late: 0, shown: 0, gap: 0, near: 99, moved: 0, top: 0, pull: 0, turn: 0, sees: false, hit: false };
  const hides = (T: number) => { const e = eye(s, gx, T); return covers(e, r, b.x, b.y, b.z) || goal(e, r, gx); }; let n = 0, dealt = false;
  const move = () => { const { x, z, vx, vz } = r; step(); o.top = Math.max(o.top, Math.hypot(r.x - x, r.z - z) / DT); const a = Math.hypot(r.vx - vx, r.vz - vz) / DT; if (dealt) o.turn = Math.max(o.turn, a); else o.pull = Math.max(o.pull, a); };
  const button = p.cross ? 'KeyA' : 'KeyD', press = Math.round(p.wait * 60), arrow = p.way > 0 ? 'ArrowUp' : 'ArrowDown';
  for (; n < 600; n++) {
    if (n === press) { key(arrow, true); key(button, true); } if (n === press + 26) key(button, false); move(); if (S.events.some((e) => e.e === 'kick')) break;
    if (beside(r, s, gx) < BODY) o.before++; if (hides(0)) o.dark++; if (inside(eye(s, gx, 0), r)) o.shown++; for (const q of S.ps) if (!q.off) o.near = Math.min(o.near, Math.hypot(q.x - r.x, q.z - r.z));
  }
  key(arrow, false); o.shown /= n; o.gap = beside(r, s, gx); o.kick = +(o.gap < BODY); o.hidden = +hides(0); o.moved = Math.hypot(r.x - x0, r.z - z0); o.sees = clear(men, r, s.x, s.z) && clear(men, r, gx, 0);
  for (let i = 1; i <= 180 && S.phase === 'play'; i++) { move(); if (S.rules.refHit >= 0) o.hit = true; if (S.events.some((e) => DEALT.includes(e.e))) dealt = true; if (beside(r, s, gx) < BODY) o[dealt ? 'back' : 'flight']++; if (i <= 90 && hides(i * DT)) o[dealt ? 'late' : 'veil']++; }
  return o;
}

console.log('\nBARAJLI FRİKİK');
{
  const L: Seen[] = [], rows = [0.4, 1.4, 3.5].map((wait) => { const A = [18, 23, 28, 31].flatMap((m) => [-14, -7, -3, 0, 3, 7, 14].flatMap((side) => [0, 1, 2, 3].map((k) => kick({ m, side, wait, seed: 60 + m * 3 + side + k, flip: k % 2 > 0, cross: k === 3, way: k > 1 ? 1 : -1, versus: m === 28 })))); L.push(...A); return [wait, A] as const; });
  const n = (A: Seen[], f: (r: Seen) => unknown) => A.filter(f).length, least = (f: (r: Seen) => number) => Math.min(...L.map(f)), most = (f: (r: Seen) => number) => Math.max(...L.map(f)), all = (f: (r: Seen) => unknown) => `${n(L, f)}/${L.length}`;
  console.log('                   koridorda                             | topu ya da kaleyi örtüyor             |\n  bekleme   vuruş   önce  vuruşta  uçuşta  oynandıktan sonra | önce  vuruşta  uçuşta  oynanınca (1.5 sn) | kadrajda');
  for (const [wait, A] of rows) { const c = (f: (r: Seen) => unknown, w: number) => String(n(A, f)).padStart(w); console.log(`  ${wait.toFixed(1)} sn ${String(A.length).padStart(8)}${c((r) => r.before, 7)}${c((r) => r.kick, 9)}${c((r) => r.flight, 8)}${c((r) => r.back, 19)} |${c((r) => r.dark, 5)}${c((r) => r.hidden, 9)}${c((r) => r.veil, 8)}${c((r) => r.late, 20)} | %${Math.round((100 * A.reduce((a, r) => a + r.shown, 0)) / A.length)}`); }
  check('düdükten vuruşa kadar koridorda değildir', !n(L, (r) => r.before || r.kick), `${all((r) => r.before || r.kick)}, vuruşta koridora en az ${least((r) => r.gap).toFixed(1)} m`); check('biri topa değene kadar koridora girmez', !n(L, (r) => r.flight), all((r) => r.flight));
  check('biri topa değene kadar topu ve kaleyi örtmez', !n(L, (r) => r.dark || r.hidden || r.veil), all((r) => r.dark || r.hidden || r.veil)); check('yerinden topu ve kaleyi görür, baraj arada değildir', L.every((r) => r.sees), all((r) => r.sees)); check('kimsenin içinde durmaz', least((r) => r.near) > 0.7, `en yakın oyuncu ${least((r) => r.near).toFixed(2)} m`);
  check('ışınlanmaz, topun yolunda doğal hızlanır', most((r) => r.top) < 7.3 && most((r) => r.pull) < 34, `en çok ${most((r) => r.top).toFixed(1)} m/s, ${most((r) => r.pull).toFixed(0)} m/s2, top oynanınca ${most((r) => r.turn).toFixed(0)}; vuruşa kadar ${most((r) => r.moved).toFixed(1)} m yürür`); check('top ona çarpmaz', !n(L, (r) => r.hit), all((r) => r.hit));
}

console.log('\nMAÇLARDA DURAN TOPLAR');
{ // the computer against itself. The whistle goes every few seconds where the ball is, or free kicks would be too rare: so he comes from wherever play has taken him, and takers, walls and runs are those of a match
  interface Row { n: number; /** kicks before which he was right in front of the ball, that came by within a metre of him, that hit him */ front: number; way: number; hit: number; least: number }
  const K: Record<string, Row> = {}, N = 6; let open = 0;
  for (let i = 0; i < N; i++) {
    const S = new Sim({ half: 110, difficulty: 0.76, seed: 7100 + i, human: false }, [0.8, 0.82]), none = newInput(), r = S.refs[0], b = S.ball; let q: Row | null = null, left = 0, near = 99, was = -1, front = false, turn = 0; S.setPhase('kickoff');
    const close = () => { if (!q) return; if (near < 1) q.way++; q.least = Math.min(q.least, near); q = null; };
    for (let t = 0; t < 40000 && S.phase !== 'full' && !S.so; t++) {
      const o = b.owner, dg = o ? Math.hypot(S.goalX(o.team) - b.x, b.z) : 99; if (S.phase === 'play' && o?.idx && S.phaseT > (dg < 31 ? 3 : 9) && !(Math.abs(b.x) > F.HX - F.BOXX && Math.abs(b.z) < F.BOXZ)) { const off = ++turn % 4 === 0; S.dead('freekick', off ? ((1 - o.team) as 0 | 1) : o.team, b.x, b.z, off ? 'offside' : 'foul'); }
      const s = S.set; if (s && S.phase === 'setpiece' && Math.hypot(r.x - s.x, r.z - s.z) < 12 && beside(r, s, S.goalX(s.team)) < BODY) front = true; S.events.length = 0; S.step(DT, none);
      if (s && s !== S.set && S.events.some((e) => e.e === 'kick')) { close(); q = K[s.kind + (s.wall ? ', baraj' : '')] ??= { n: 0, front: 0, way: 0, hit: 0, least: 99 }; q.n++; if (front) q.front++; front = false; left = 72; near = 99; } else if (S.phase !== 'setpiece') front = false;
      const hit = S.rules.refHit >= 0 && was < 0; was = S.rules.refHit; if (hit && !q) open++; if (q) { if (hit) q.hit++; if (b.y < HEAD) near = Math.min(near, Math.hypot(b.x - r.x, b.z - r.z)); if (!--left || S.phase !== 'play') close(); }
      if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
    }
  }
  console.log("                       kez | topun önünde bekledi  top 1 m'den yakın geçti  çarptı  en yakın"); for (const [k, v] of Object.entries(K)) console.log(`  ${k.padEnd(18)} ${String(v.n).padStart(5)} | ${String(v.front).padStart(20)} ${String(v.way).padStart(24)} ${String(v.hit).padStart(7)}  ${v.least.toFixed(1)} m`);
  const w = K['freekick, baraj']; check('maçta da barajlı frikikte topun önünde değildir, top ona çarpmaz', w?.n > 20 && !w.front && !w.hit, `${w?.n} frikik, önünde ${w?.front}, çarpan ${w?.hit}; akan oyunda çarpan ${open}`);
}

console.log(`\n${bad ? `${bad} HATA` : 'hepsi tamam'}, ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exit(bad ? 1 : 0);
