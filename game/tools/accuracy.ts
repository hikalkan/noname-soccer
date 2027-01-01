// node tools/accuracy.ts [matches] - shots on target and saves: what the match counts against what has really happened to the ball. BEFORE = the same game with the old lines in it
// 1. laboratory: real shots at a keeper. Whatever he has touched is played once more without him: only then it is known whether it was going in
// 2. one by one: post, bar, a man on the line, gloves and post, rebounds, own goals, a ball that was going wide, one that is no longer on its way, penalties
// 3. whole matches, both versions side by side: every step and every event the same but for these two numbers, and the shot map agrees with them
// Only this tool flies the ball again. The game does not: it reads the path it has anyway.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { plan } from '../src/game/keeper.ts';
import { Ledger, type Shot } from '../src/game/ledger.ts';
import { frame, inNet } from '../src/game/mouth.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Ball, type Ev, type Pl } from '../src/game/types.ts';

const MATCHES = +(process.argv[2] ?? 24), DT = 1 / 60, IDLE = newInput(), W: any = globalThis; let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t);

// ------------------------------------------------------------------ the old rules: [file, as it is, as it was]. Whoever rewrites one of these lines hears of it here
const RULES: readonly (readonly [string, string, string])[] = [
  ['keeper.ts', "if (s.out === 'miss') { if (s.shot) S.dived = b.shot; return; }", "if (s.out === 'miss') { if (b.shot && !b.shot.on && s.shot) { b.shot.on = true; if (!S.so) S.stats.on[b.shot.by.team]++; } return; }"],
  ['keeper.ts', 'if (by) { if (b.shot !== S.dived) S.addMeter(by.team, 0.08); if (!S.so && goalward(S, p)) { S.stats.on[by.team]++; S.stats.saves[p.team]++; } S.addMeter(p.team, 0.06); }', 'if (by) { if (!b.shot!.on) { b.shot!.on = true; if (!S.so) S.stats.on[by.team]++; S.addMeter(by.team, 0.08); } if (!S.so) S.stats.saves[p.team]++; S.addMeter(p.team, 0.06); }'],
  ['sim.ts', 'if (shooter && !own) this.stats.saves[1 - team] = this.savedBefore;', ''],
  ['ledger.ts', "case 'save': if (!e.by) this.close(S, e.gk); else if (S.stats.on[e.by.team] !== this.on[e.by.team]) this.mark(S, 'save', e.gk); else { if (s && !e.caught) s.turned = true; this.mark(S, 'block', e.gk); } break;", "case 'save': if (e.by) this.mark(S, 'save', e.gk); else this.close(S, e.gk); break;"],
];
const OLD = '?before'; registerHooks({
  resolve: (s, c, next) => { const r = next(s, c); return c.parentURL?.endsWith(OLD) && r.url.includes('/src/game/') ? { ...r, url: r.url + OLD } : r; },
  load: (url, c, next) => { const r = next(url, c); if (!url.endsWith(OLD)) return r; let source = String(r.source); for (const [file, now, was] of RULES) { if (!url.endsWith(`/${file}${OLD}`)) continue; const parts = source.split(now); if (parts.length !== 2) throw Error(`${file}: isabet kuralı bulunamadı: ${now}`); source = parts.join(was); } return { ...r, source }; },
});
interface Game { Sim: typeof Sim; Ledger: typeof Ledger }
const NOW: Game = { Sim, Ledger }, BEFORE: Game = { Sim: ((await import('../src/game/sim.ts' + OLD)) as Game).Sim, Ledger: ((await import('../src/game/ledger.ts' + OLD)) as Game).Ledger };

// ------------------------------------------------------------------ one shot
interface Lab { S: Sim; book: Ledger; me: Pl; guard: Pl; gk: Pl; end: number; att: 0 | 1 }
/** after every step: what has happened in it */
type Turn = (L: Lab, E: readonly Ev[]) => void;
interface Run extends Lab { /** steps until gloves have got to it, -1 = they have not */ touch: number; saves: number; /** the keeper has dived past it */ vain: boolean; post: boolean; blocked: boolean; goal: Extract<Ev, { e: 'goal' }> | null }
interface Set { far: number; z: number; az: number; power: number; /** a real shot, but led to this place over the goal line: y, z, m/s */ to?: readonly [number, number, number]; /** without a keeper from this step on */ gone?: number; /** it goes on when somebody has the ball, until there have been so many shots */ shots?: number }
/** n decides who attacks which goal, and all the rest */
function shoot({ Sim, Ledger }: Game, n: number, o: Set, turn: Turn = () => {}): Run {
  const att = (n & 1) as 0 | 1, end = n & 2 ? 1 : -1, S = new Sim({ half: 600, difficulty: 0.76, seed: 7000 + n, human: false }, [0.8, 0.8]), me = S.mates(att)[9], gk = S.gk(1 - att), guard = S.ps[(1 - att) * 11 + 3], b = S.ball, L: Lab = { S, book: new Ledger(), me, guard, gk, end, att };
  const r: Run = { ...L, touch: -1, saves: 0, vain: false, post: false, blocked: false, goal: null }, at = (p: Pl, d: number, z: number, face: number) => Object.assign(p, { x: end * (F.HX - d), z, face: (face * Math.PI) / 2 });
  S.dir = att ? [-end, end] : [end, -end]; for (const p of S.ps) p.off = p !== me && p !== gk; at(me, o.far + 0.5, o.z, end); at(gk, 1.5, o.z * 0.12, -end); at(guard, 30, 20, -end);
  S.setPhase('play'); S.set = null; S.now = 3; S.putBall(end * (F.HX - o.far), o.z); S.gain(me); S.startKick(me, 'shot', o.power, end, o.az, null); S.events.length = 0; let led = false;
  for (let i = 0; i < 300 && S.phase === 'play' && !(r.book.shots.length && b.owner && !o.shots) && S.stats.shots[att] < (o.shots ?? 2); i++) {
    if (i === o.gone) gk.off = true; S.step(DT, IDLE); r.book.step(S); const E = S.events.splice(0); r.vain ||= !!gk.save?.done && gk.save.shot && gk.save.out === 'miss';
    for (const e of E) { if (e.e === 'save' && e.by) { r.saves++; if (r.touch < 0) r.touch = i; } if (e.e === 'post') r.post = true; if (e.e === 'block') r.blocked = true; if (e.e === 'goal') r.goal = e; if (e.e === 'kick' && o.to && !led) { led = true; lead(L, ...o.to); } }
    turn(L, E);
  } return r;
}
/** from where it is to (y, z) over the goal line, without any spin */
const lead = ({ S, end }: Lab, y: number, z: number, pace: number) => { const b = S.ball; b.curl = b.lift = b.wob = 0; (S as any).launch(end * F.HX, y, z, Math.hypot(end * F.HX - b.x, z - b.z) / pace); };
/** what the match and its map say about the shots of this side: on target, saved, and how the first one has ended */
const says = (r: Run) => `${r.S.stats.on[r.att]}/${r.S.stats.saves[1 - r.att]} ${r.book.shots[0]?.end ?? '-'}`;
/** the numbers and the map are the same thing told twice */
const agrees = (S: Sim, B: Ledger) => ([0, 1] as const).every((t) => { const L = B.shots.filter((s) => s.team === t); return L.length === S.stats.shots[t] && L.filter((s) => s.on).length === S.stats.on[t] && L.filter((s) => s.end === 'save').length === S.stats.saves[1 - t]; }) && B.shots.every((s) => s.on === (s.end === 'goal' || s.end === 'save'));

head('1. LABORATUVAR  gerçek şut, kaleci karşısında; dokunduğu her şut bir de onsuz');
{
  const N = 1600, wrong: string[] = [], unlike: string[] = [], sum = { goal: 0, wood: 0, save: 0, frame: 0, off: 0, vain: 0 }, old = { wood: 0, off: 0 }, ways = new Set<string>();
  for (let n = 0; n < N; n++) {
    const R = new Rng(n + 1), o: Set = { far: R.range(8, 20), z: R.range(-7, 7), az: R.range(-1, 1), power: R.range(0.45, 0.95) }, r = shoot(NOW, n, o), was = shoot(BEFORE, n, o); if (!r.book.shots.length) continue; const on = r.S.stats.on[r.att], kept = r.S.stats.saves[1 - r.att], end = r.book.shots[0].end, fail = (what: string) => wrong.push(`şut ${n}: ${what}, ${says(r)}`);
    if (r.S.ball.x !== was.S.ball.x || r.S.rng.s !== was.S.rng.s || r.S.meter.join() !== was.S.meter.join() || r.S.score.join() !== was.S.score.join()) unlike.push(String(n)); if (!agrees(r.S, r.book)) fail('harita başka');
    if (r.goal) { sum.goal++; if (on !== 1 || kept || end !== 'goal') fail('gol'); }
    else if (r.saves) { const free = shoot(NOW, n, { ...o, gone: r.touch }), going = free.goal ? 'in' : free.post ? 'wood' : 'out'; ways.add(`${r.att} ${r.end}`); if (going === 'in') sum.save++; else if (going === 'wood') sum.frame++; if (going === 'out' ? on || kept : going === 'in' && (on !== 1 || kept !== 1 || end !== 'save')) fail(`kalecisiz ${going}`); }
    else { if (r.vain) sum.vain++; if (r.post) { sum.wood++; old.wood += was.S.stats.on[r.att]; } else { sum.off++; old.off += was.S.stats.on[r.att]; } if (on || kept) fail('ne gol ne kurtarış'); }
  }
  console.log(`    ${N} şut: ${sum.goal} gol, ${sum.save} kurtarış, ${sum.frame} çerçeveye giden topa dokunuş, ${sum.wood} direkten, ${sum.off} dışarı; ${sum.vain} tanesinde kaleci boşa uçtu`);
  check('eski kural yakalanır', old.wood > 5, `direkten dönen ${sum.wood} şutun ${old.wood} tanesi, dışarı giden ${sum.off} şutun ${old.off} tanesi isabet yazılmış`); check('gol 1/0, kalecisiz girecek top 1/1, direkten dönen ve dışarı giden 0/0; harita aynısını söyler', !wrong.length && sum.save > 50 && ways.size === 4, wrong.slice(0, 4).join(' | ')); check('top, zar, skor ve fırtına eskisi gibi', !unlike.length, unlike.slice(0, 5).join(', '));
}

// ------------------------------------------------------------------
head('2. TEK TEK  isabet/kurtarış ve haritadaki son, eski → yeni');
{
  /** the side of the goal it goes to */ const side = (n: number) => (n & 4 ? 1 : -1), parried = (E: readonly Ev[]) => E.some((e) => e.e === 'save' && e.by && !e.caught), hit = (E: readonly Ev[]) => E.some((e) => e.e === 'post');
  /** the ball somewhere else, on another way. x = metres in front of the line, + vx = towards it */ const put = ({ S, end }: Lab, x: number, y: number, z: number, vx: number, vy: number, vz: number) => { Object.assign(S.ball, { owner: null, x: end * (F.HX - x), y, z, vx: end * vx, vy, vz, curl: 0, lift: 0, wob: 0 }); };
  const into = (L: Lab) => put(L, 1, 0.6, L.gk.z > 0 ? -2 : 2, 16, 0, 0), once = (f: (L: Lab, E: readonly Ev[]) => boolean): Turn => { let done = false; return (L, E) => { if (!done) done = f(L, E); }; };
  /** he is put in the way of a ball that goes wide and does with it what he would do with any other */ const meets = (out: 'catch' | 'parry') => once((L, E) => { const { S, gk, end } = L, b = S.ball; if (!b.shot || E.length || (F.HX - 1.2 - b.x * end) / (b.vx * end) > 0.2) return false; const q = S.ghost(); let T = 0; while (q.x * end < F.HX - 1.2) { S.fly(q, DT, false); T += DT; } S.resetPl(gk); gk.x = q.x; gk.z = q.z - Math.sign(q.z) * 0.8; plan(S, gk, T, q.x, q.y, q.z, out, true); return true; });
  const far = { far: 13, z: 1, az: 0.5, power: 0.7 }, CASES: [string, (n: number) => Set, () => Turn, (r: Run) => boolean, string, (r: Run) => boolean][] = [
    ['kaleci boşa uçtu, direkten döndü', (n) => ({ ...far, far: 11 + (n % 5), to: [1, side(n) * F.GW, 24] }), () => () => {}, (r) => r.vain && r.post && !r.saves && !r.goal, '0/0 post', () => true],
    ['kaleci boşa uçtu, üst direkten döndü', (n) => ({ ...far, to: [F.GH, side(n) * 1.8, 27] }), () => () => {}, (r) => r.vain && r.post && !r.saves && !r.goal, '0/0 post', () => true],
    ['kaleci boşa uçtu, direğin dibinden dışarı', (n) => ({ ...far, to: [0.9, side(n) * (F.GW + 0.23), 27] }), () => () => {}, (r) => r.vain && !r.post && !r.saves, '0/0 off', () => true],
    ['direğe çarpıp girdi, kaleci dokunmadı', (n) => ({ ...far, z: -side(n) * 7, to: [1, side(n) * (F.GW - 0.12 - (n % 7) * 0.015), 27] }), () => () => {}, (r) => r.post && !r.saves && !!r.goal, '1/0 goal', (r) => r.book.shots[0].post],
    ['kaleci tuttu ya da çeldi', (n) => ({ ...far, far: 17, to: [0.8, side(n) * 2, 21] }), () => () => {}, (r) => r.saves > 0 && !r.post && !r.goal, '1/1 save', () => true],
    ['eldivenden direğe, girmedi', (n) => ({ ...far, far: 17, to: [0.8, side(n) * 2, 25] }), () => once((L, E) => { if (!parried(E)) return false; put(L, 0.9, 1, 3.1, 14, 0, 14); return true; }), (r) => r.saves === 1 && r.post && !r.goal, '1/1 save', (r) => r.book.shots[0].post],
    ['eldivenden direğe ve içeri', (n) => ({ ...far, far: 17, to: [0.8, side(n) * 2, 25] }), () => once((L, E) => { if (!parried(E)) return false; put(L, 0.35, 1, 2.5, 6, 0, 18); return true; }), (r) => r.saves === 1 && r.post && !!r.goal, '1/0 goal', (r) => r.book.shots[0].post],
    ['kaleci geçildi, çizgide savunmacıya çarptı', (n) => ({ ...far, to: [0.9, side(n) * 3, 27] }), () => once((L, E) => { const { S, guard, gk, end } = L, b = S.ball; if (!b.shot || E.length || !gk.save?.done || gk.save.out !== 'miss' || b.x * end > F.HX - 0.9) return false; const u = F.HX - 0.45 - b.x * end; Object.assign(guard, { off: false, x: end * (F.HX - 0.45), z: b.z + (b.vz * u) / (b.vx * end), vx: 0, vz: 0, face: (-end * Math.PI) / 2, cool: 0 }); return true; }), (r) => r.vain && r.blocked && !r.post && !r.goal && !r.saves, '0/0 block', (r) => r.book.shots[0].foe === r.guard.idx],
    ['savunmacıya çarpıp girdi', (n) => ({ ...far, to: [0.9, side(n) * 2, 25] }), () => { let set = false; return once((L, E) => { const { S, guard, end } = L, b = S.ball; if (E.some((e) => e.e === 'block')) { into(L); return true; } if (!set && b.shot && !E.length) { set = true; Object.assign(guard, { off: false, x: b.x + b.vx * 0.12, z: b.z + b.vz * 0.12, vx: 0, vz: 0, face: (-end * Math.PI) / 2, cool: 0 }); } return false; }); }, (r) => r.blocked && !r.saves && !!r.goal, '1/0 goal', (r) => r.book.shots[0].turned && !r.goal!.own],
    ['auta giden topu çeldi', (n) => ({ ...far, to: [1, side(n) * (F.GW + 0.9), 22] }), () => meets('parry'), (r) => r.saves === 1 && !r.goal, '0/0 block', (r) => r.book.shots[0].foe === 0],
    ['auta giden topu tuttu', (n) => ({ ...far, to: [1, side(n) * (F.GW + 0.9), 22] }), () => meets('catch'), (r) => r.saves === 1 && !r.goal, '0/0 block', (r) => r.book.shots[0].foe === 0],
    ['direkten dönen bekleyen şutu havadan topladı', (n) => ({ ...far, to: [F.GH, side(n) * 1.8, 27] }), () => once((L, E) => { const { S, gk, me, end } = L; if (!hit(E) || !S.ball.shot) return false; put(L, 4, 2.2, gk.z, -1.5, 4.5, 0); S.resetPl(gk); gk.x = end * (F.HX - 3); gk.face = (-end * Math.PI) / 2; me.x = -end * 20; return true; }), (r) => r.saves === 1 && r.post && !r.goal, '0/0 post', () => true],
    ['kurtarış, dönen topa ikinci şut, gol', (n) => ({ ...far, far: 17, to: [0.8, side(n) * 2, 25], shots: 3 }), () => { let again = false; return (L, E) => { const { S, me, gk, end } = L; if (!again && parried(E)) { again = true; put(L, 9, F.BALL, 0, 0, 0, 0); S.resetPl(me); me.x = end * (F.HX - 9.5); me.z = 0; me.face = (end * Math.PI) / 2; S.gain(me); S.startKick(me, 'shot', 0.7, end, 0.5, null); gk.z = -20; } else if (again && E.some((e) => e.e === 'kick')) lead(L, 1, 1, 28); }; }, (r) => r.book.shots.length === 2 && !!r.goal, '2/1 save', (r) => r.book.shots[1].end === 'goal' && r.book.shots[1].on && r.book.goals[0].shot === r.book.shots[1]],
    ['direkten döndü, sonra savunmacı kendi kalesine attı', (n) => ({ ...far, to: [1, side(n) * F.GW, 27] }), () => once((L, E) => { const { S, guard } = L, b = S.ball; if (!hit(E)) return false; b.shot = null; b.last = guard; b.lastTeam = guard.team; S.lastShot!.t -= 2; into(L); return true; }), (r) => !r.saves && !!r.goal?.own, '0/0 post', (r) => !r.book.goals[0].shot],
    ['kurtarış, sonra savunmacı kendi kalesine attı', (n) => ({ ...far, far: 17, to: [0.8, side(n) * 2, 25] }), () => once((L, E) => { const { S, guard } = L, b = S.ball; if (!parried(E)) return false; b.last = guard; b.lastTeam = guard.team; S.lastShot!.t -= 2; into(L); return true; }), (r) => r.saves === 1 && !!r.goal?.own, '1/1 save', (r) => !r.book.goals[0].shot],
  ];
  for (const [name, set, turn, meant, want, more] of CASES) {
    const seen: Record<string, number> = {}, was: Record<string, number> = {}, ways = new Set<string>(); let n = 0, runs = 0, wrong = 0; for (; n < 800 && (runs < 16 || ways.size < 4); n++) { const r = shoot(NOW, n, set(n), turn()); if (!meant(r)) continue; runs++; ways.add(`${r.att} ${r.end}`); seen[says(r)] = (seen[says(r)] ?? 0) + 1; if (says(r) !== want || !more(r) || !agrees(r.S, r.book)) wrong++; const q = says(shoot(BEFORE, n, set(n), turn())); was[q] = (was[q] ?? 0) + 1; }
    const tell = (o: Record<string, number>) => Object.entries(o).map(([k, v]) => `${v}× ${k}`).join(', '); check(name, runs >= 16 && ways.size === 4 && !wrong, `${tell(was) || 'yok'} → ${tell(seen) || 'yok'}`);
  }
}
{ // a penalty in the match, from the whistle on: taker and keeper do as they like
  const ends: Record<string, number> = {}, wrong: string[] = []; let old = 0; for (let n = 0; n < 160; n++) {
    const L = [NOW, BEFORE].map(({ Sim, Ledger }) => { const t = (n & 1) as 0 | 1, S = new Sim({ half: 600, difficulty: 0.76, seed: 8100 + n, human: false }, [0.8, 0.8]), book = new Ledger(); let goal = false, saved = false, post = false, left = 60; S.setPhase('play'); S.set = null; S.dead('penalty', t, S.goalX(t) - S.dir[t] * F.SPOT, 0, 'foul'); for (let i = 0; i < 900 && left > 0; i++) { S.step(DT, IDLE); book.step(S); for (const e of S.events.splice(0)) { if (e.e === 'goal') goal = true; if (e.e === 'save' && e.by) saved = true; if (e.e === 'post') post = true; } if (book.shots.length && (S.phase !== 'play' || S.ball.owner || !S.ball.shot)) left--; if (book.shots.length > 1) break; } return { S, book, t, goal, saved, post }; }), [q, was] = L;
    if (q.book.shots.length !== 1) continue; const how = q.goal ? 'gol' : q.saved ? 'kurtarış' : q.post ? 'direk' : 'dışarı', want = q.goal ? '1/0' : q.saved ? '1/1' : '0/0', got = `${q.S.stats.on[q.t]}/${q.S.stats.saves[1 - q.t]}`; ends[how] = (ends[how] ?? 0) + 1; if (got !== want || !agrees(q.S, q.book)) wrong.push(`${n} ${how} ${got}`); if (was.S.stats.on[was.t] !== q.S.stats.on[q.t]) old++;
  } check('maç içinde penaltı: gol 1/0, kurtarış 1/1, direk ve dışarı 0/0', !wrong.length && ends.gol > 20 && ends['kurtarış'] > 5 && (ends.direk ?? 0) + (ends['dışarı'] ?? 0) > 0, wrong.slice(0, 4).join(' | ') || `${Object.entries(ends).map(([k, v]) => `${k} ${v}`).join(', ')}; eskiden ${old} tanesi başka`);
}

// ------------------------------------------------------------------
head(`3. TAM MAÇLAR  eski ve yeni yan yana, ${MATCHES} maç`);
{
  type Way = Pick<Ball, 'x' | 'y' | 'z' | 'vx' | 'vy' | 'vz' | 'curl' | 'lift'>; const way = (b: Ball): Way => ({ x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, curl: b.curl, lift: b.lift });
  /** what would have become of it if nobody had touched it any more, with post and bar */
  const alone = (S: Sim, q: Way): 'in' | 'wood' | 'out' => { let wood = false; for (let i = 0; i < 400 && Math.hypot(q.vx, q.vz) > 0.2; i++) { const from = { x: q.x, y: q.y, z: q.z }; S.fly(q, DT / 2, false); if (Math.abs(q.x) > F.HX - 1 && frame(from, q, DT / 2) > 0) wood = true; if (Math.abs(q.x) >= F.HX + F.BALL) return inNet(q) ? 'in' : wood ? 'wood' : 'out'; } return wood ? 'wood' : 'out'; };
  /** a shot as it can be seen from outside, without asking the match or its map */ interface Seen { team: 0 | 1; goal: boolean; touch: '' | 'in' | 'wood' | 'out'; /** his own side has played it on */ again: boolean }
  const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'); W.window = W; let dice = new Rng(1); Math.random = () => dice.next();
  const pulse = (S: Sim) => { const b = S.ball, L = [b.x, b.y, b.z, b.vx, b.vy, b.vz, b.hot, b.owner?.id ?? -1, b.last?.id ?? -1, b.shot ? 1 : 0, S.rng.s, ...S.meter, ...S.score, S.time, S.phaseT, S.count]; for (const p of S.ps) L.push(p.x, p.z, p.vx, p.vz, p.face, p.t, p.cool); return L; }, told = (S: Sim) => JSON.stringify(S.events, (_, v) => (v && typeof v === 'object' && 'idx' in v ? v.id : v)), rest = (S: Sim) => JSON.stringify({ ...S.stats, on: 0, saves: 0 });
  const late: string[] = [], wrong: string[] = [], odd: Record<string, number> = {}, rows: string[] = [], sum = { shots: 0, goals: 0, own: 0, so: 0, wood: 0, on: [0, 0], saves: [0, 0] }, spent = [0n, 0n]; let steps = 0, kept = 0;
  for (let m = 0; m < MATCHES; m++) {
    const human = m % 3 > 0, cfg = { half: 110, difficulty: [0.45, 0.76, 0.95, 0.62][m % 4], seed: 60300 + m, human, style: STYLES[1 + (m % 4)], extra: m % 5 === 0 }, S = new Sim(cfg, [0.8, 0.8]), old = new BEFORE.Sim(cfg, [0.8, 0.8]), book = new Ledger(), book0 = new BEFORE.Ledger(), I = newInput(), seen: Seen[] = []; dice = new Rng(900 + m); const game: any = (W.__game = { S, ctl: {} }); (0, eval)(BOT);
    const fail = (what: string) => wrong.push(`maç ${m}: ${what}`); let same = true, frozen = ''; S.setPhase('kickoff'); old.setPhase('kickoff');
    for (let i = 0; i < 60 * 900 && S.phase !== 'full'; i++) {
      if (human) game.ctl.bot(I); const twin = structuredClone(I), was = way(S.ball), last = S.lastShot, run = (k: number) => { const t = process.hrtime.bigint(); if (k) S.step(DT, I); else old.step(DT, twin); spent[k] += process.hrtime.bigint() - t; }; run(i & 1); run(1 - (i & 1)); steps++; for (const k of BTNS) I[k].pressed = I[k].released = false;
      if (same) { const a = pulse(old), b = pulse(S); if (a.some((v, k) => v !== b[k]) || told(old) !== told(S)) { same = false; late.push(`maç ${m}, adım ${i}`); } }
      book.step(S); book0.step(old); const b = S.ball, q = seen.at(-1); if (q && S.lastShot === last && !b.shot && b.last?.team === q.team) q.again = true;
      if (S.so) { const now = `${S.stats.on} ${S.stats.saves} ${S.stats.shots}`; if (frozen && now !== frozen) fail('seri penaltı sayıya karıştı'); frozen = now; }
      else for (const e of S.events) { if (e.e === 'kick' && S.lastShot !== last && S.lastShot?.by === e.p) seen.push({ team: e.p.team, goal: false, touch: '', again: false }); const q = seen.at(-1); if (e.e === 'save' && e.by && q) { if (q.touch || q.team !== e.by.team) fail('aynı şuta iki kurtarış'); q.touch = alone(S, was); } if (e.e === 'goal' && !e.own && q && q.team === e.team && !q.again) q.goal = true; }
      for (const G of [S, old]) { G.events.length = 0; if (G.phase === 'goal' && G.phaseT > 0.6) G.afterGoal(G.lastGoal === 0 ? 1 : 0); if (G.phase === 'half') G.nextHalf(); }
    }
    if (S.phase !== 'full') fail('bitmedi'); if (rest(S) !== rest(old)) late.push(`maç ${m}: öteki istatistikler`); if (!agrees(S, book)) fail(`harita ile sayılar: isabet ${S.stats.on}, kurtarış ${S.stats.saves}`); if (book.shots.length !== seen.length) fail(`şut ${book.shots.length}/${seen.length}`);
    seen.forEach((q, i) => { const s = book.shots[i] as Shot | undefined, z = book0.shots[i] as Shot | undefined; if (!s || !z) return; const at = `${s.at.period}. devre ${s.at.m.toFixed(1)}: ${s.end}${s.on ? ', isabet' : ''}`; if (q.goal !== (s.end === 'goal')) fail(`${at}, ama ${q.goal ? 'gol' : 'gol değil'}`); if (!q.goal && (q.touch === 'in' ? s.end !== 'save' : q.touch !== 'wood' && s.on)) fail(`${at}, ama kalecisiz ${q.touch || 'dokunulmamış'}`); if (q.touch === 'wood') sum.wood++; if (z.on !== s.on) { const k = `${z.end} isabet yazılmış`; odd[k] = (odd[k] ?? 0) + 1; } if (q.goal && q.touch) kept++; });
    for (const t of [0, 1]) if (S.stats.on[t] !== book.goals.filter((g) => g.team === t && g.shot).length + S.stats.saves[1 - t]) fail(`isabet ${S.stats.on[t]}, şut golü ve kurtarış toplamı değil`);
    if (old.stats.on.join() !== S.stats.on.join() || old.stats.saves.join() !== S.stats.saves.join()) rows.push(`maç ${m}: skor ${S.score.join('-')}, şut ${S.stats.shots.join('-')}, isabet ${old.stats.on.join('-')} → ${S.stats.on.join('-')}, kurtarış ${old.stats.saves.join('-')} → ${S.stats.saves.join('-')}`);
    [old, S].forEach((G, k) => { for (const t of [0, 1]) { sum.on[k] += G.stats.on[t]; sum.saves[k] += G.stats.saves[t]; } }); sum.shots += S.stats.shots[0] + S.stats.shots[1]; sum.goals += S.score[0] + S.score[1]; sum.own += book.goals.filter((g) => g.own).length; sum.so += +!!S.so;
  }
  const each = (v: number) => (v / MATCHES).toFixed(2), us = spent.map((t) => Number(t) / steps / 1000);
  console.log(`    ${sum.shots} şut, ${sum.goals} gol (kendi kalesine ${sum.own}), ${sum.so} seri penaltı; isabet ${sum.on.join(' → ')}, kurtarış ${sum.saves.join(' → ')}; maç başına isabet ${sum.on.map(each).join(' → ')}, kurtarış ${sum.saves.map(each).join(' → ')}`); console.log(`    düzelen: ${Object.entries(odd).map(([k, v]) => `${k} ${v}`).join(', ') || 'yok'}; hem gol hem kurtarış ${kept}; çerçeveye giden topa dokunuş ${sum.wood}`); for (const r of rows.slice(0, 12)) console.log('      ' + r);
  check('her golün ve gerçek kurtarışın şutu bir isabet, başkası değil; şut haritası aynısını söyler', !wrong.length, wrong.slice(0, 5).join(' | ')); check('isabet ve kurtarış dışında her adım, her olay ve her istatistik aynı', !late.length, late.slice(0, 4).join(' | '));
  check('bir adımın süresi kareye sığar', us[1] < 1e6 / 60 / 10, `${steps} adım, ortalama ${us[0].toFixed(1)} → ${us[1].toFixed(1)} µs, kare ${(1e6 / 60).toFixed(0)} µs`);
}
console.log(bad ? `\n${bad} HATA` : `\nHEPSİ GEÇTİ, ${(performance.now() / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1;
