// node tools/credited.ts [lab] - a shot that goes in off a defender is a shot on target, like every other goal somebody has shot, and no shot is ever counted twice. BEFORE = the same sim.ts with the old line in it
// 1. laboratory: one shooter, one defender who throws himself in front of it, one keeper; real shots, whatever becomes of them
// 2. the same shots led on by hand to what is rare: in off the keeper, off a defender and the keeper, a real own goal, a rebound that is carried in, a goal that is not given
// 3. whole matches, both versions side by side: every step the same but for this one number, and the shot map agrees with it. `lab` leaves them out
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Ledger, type End, type Shot } from '../src/game/ledger.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Ev, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, IDLE = newInput(), W: any = globalThis; let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t);

/** the only thing that is different, new and old: whoever rewrites it hears of it here */
const RULE = ['if (shooter && !own && this.stats.on[team] === this.onBefore) this.stats.on[team]++;', 'if (b.shot && !own && !b.shot.on && !this.so) this.stats.on[team]++;'] as const;
registerHooks({ load: (url, c, next) => { const r = next(url, c); if (!url.endsWith('/sim.ts?before')) return r; const parts = String(r.source).split(RULE[0]); if (parts.length !== 2) throw Error('sim.ts: isabet kuralı bulunamadı: ' + RULE[0]); return { ...r, source: parts.join(RULE[1]) }; } });
const Before = ((await import('../src/game/sim.ts' + '?before')) as { Sim: typeof Sim }).Sim;

// ------------------------------------------------------------------ one shot
interface Lab { S: Sim; me: Pl; guard: Pl; gk: Pl; end: number }
/** what is done by hand after something has happened. True = this is the run it was meant for */
type Turn = (L: Lab, e: Ev) => boolean | void;
interface Run extends Lab { book: Ledger; shot: Shot | undefined; goal: Extract<Ev, { e: 'goal' }> | null; refused: boolean; saves: number; /** a defender has got in its way */ turned: boolean; /** the keeper has seen it go by: on target without a save */ beaten: boolean; on: number; led: boolean; /** who of his side has played it on since, on purpose and not as a shot (a ball that only hits him is a `touch`): from there it is another ball */ again: Pl | null; /** what has happened, to be read */ log: string[] }
/** n decides who attacks which goal, and all the rest */
function shoot(Game: typeof Sim, n: number, turn: Turn = () => {}): Run {
  const att = (n & 1) as 0 | 1, end = n & 2 ? 1 : -1, R = new Rng(n + 1), S = new Game({ half: 600, difficulty: 0.76, seed: 7000 + n, human: false }, [0.8, 0.8]), me = S.mates(att)[9], gk = S.gk(1 - att), guard = S.ps[(1 - att) * 11 + 3], book = new Ledger(), L: Lab = { S, me, guard, gk, end };
  const far = R.range(9, 19), z = R.range(-6, 6), near = R.range(2, 5), at = (p: Pl, d: number, side: number, face: number) => Object.assign(p, { x: end * (F.HX - d), z: side, face: (face * Math.PI) / 2 });
  S.dir = att ? [-end, end] : [end, -end]; for (const p of S.ps) p.off = p !== me && p !== guard && p !== gk; at(me, far + 0.5, z, end); at(guard, far - near, z * (1 - near / far) + R.range(-0.4, 0.4), -end); at(gk, 1.5, z * 0.12, -end);
  S.setPhase('play'); S.set = null; S.now = 3; S.putBall(end * (F.HX - far), z); S.gain(me); S.startKick(me, 'shot', R.range(0.45, 0.95), end, R.range(-1, 1), null); S.events.length = 0;
  const r: Run = { ...L, book, shot: undefined, goal: null, refused: false, saves: 0, turned: false, beaten: false, on: 0, led: false, again: null, log: [] };
  const who = (p: Pl) => `${p.team === att ? 'hücumcu' : p.idx ? 'savunmacı' : 'kaleci'} ${p.idx}`, note = (what: string) => r.log.push(`${S.now.toFixed(2)} ${what}`);
  for (let i = 0; i < 300 && S.phase === 'play' && !(r.shot && S.ball.owner) && S.stats.shots[att] < 2; i++) {
    const struck = !!r.shot; S.step(DT, IDLE); book.step(S); r.shot = book.shots[0]; if (S.ball.shot?.on) r.beaten = true;
    for (const e of S.events.splice(0)) {
      if (e.e === 'kick') { const on = struck && S.stats.shots[att] < 2; if (on && e.p.team === att) r.again = e.p; note(`${e.kind}, ${who(e.p)}${on ? ' (şut değil)' : ''}`); }
      if (e.e === 'block' || e.e === 'touch') note(`${e.e === 'block' ? 'engel' : 'çarptı'}, ${who(e.p)}`); if (e.e === 'save') note('kaleci'); if (e.e === 'goal') note(`gol, ${who(e.by)}`);
      if (e.e === 'goal') r.goal = e; if (e.e === 'nogoal') r.refused = true; if (e.e === 'save' && e.by) r.saves++; if (r.shot && (e.e === 'block' || e.e === 'touch') && e.p === guard) r.turned = true; if (turn(L, e)) r.led = true;
    }
  } r.on = S.stats.on[att]; return r;
}
/** the match and the map say the same about it: on target once or not at all, and this is how it ended */
const says = (r: Run, on: number, end?: End) => r.on === on && !!r.shot && r.shot.on === on > 0 && (!end || r.shot.end === end) && r.S.stats.on[1 - r.me.team] === 0;
/** his goal, and it belongs to the shot */
const scored = (r: Run) => !!r.goal && !r.goal.own && r.goal.by === r.me && r.S.score[r.me.team] === 1 && r.book.goals.length === 1 && r.book.goals[0].shot === r.shot;
/** `by` has scored without a shot: one goal, his, with no distance and no shot to it, and the shot before it is still the only one and no goal */
const bare = (r: Run, by: Pl) => { const g = r.goal, q = r.book.goals, t = by.team; return !!g && !g.own && g.by === by && g.team === t && g.dist === 0 && r.S.score[t] === 1 && r.S.stats.shots[t] === 1 && r.book.shots.length === 1 && r.shot!.end !== 'goal' && q.length === 1 && q[0].by === by.idx && !q[0].own && !q[0].shot; };

head('1. LABORATUVAR  gerçek şut, gerçek engel');
{
  const N = 3000, kinds: Record<string, Run[]> = {}, first: string[] = [], again: string[] = []; let missed = 0, unlike = 0, spoiled = 0;
  for (let n = 0; n < N; n++) {
    const old = shoot(Before, n), r = shoot(Sim, n), a = old.S.ball, b = r.S.ball; if (!r.shot) continue; if (a.x !== b.x || a.y !== b.y || a.z !== b.z || old.S.rng.s !== r.S.rng.s || old.S.score.join() !== r.S.score.join() || old.S.meter.join() !== r.S.meter.join()) unlike++;
    const kind = r.goal ? (r.goal.own ? 'kendi kalesine' : r.again ? 'yeniden oynanıp gol' : r.saves ? 'kaleciden gol' : r.turned ? 'savunmadan gol' : 'temiz gol') : r.saves ? 'kurtarış' : r.beaten ? 'kaleciyi geçti, girmedi' : r.turned ? 'engel' : 'dışarı ya da direk'; (kinds[kind] ??= []).push(r); if (kind === 'yeniden oynanıp gol') again.push(`şut ${n}: ${r.log.join('; ')}; ilk şut haritada ${r.shot.end}, isabet ${r.on}`); if (kind === 'savunmadan gol' && !old.on) missed++; if (kind !== 'savunmadan gol' && old.on !== r.on) { spoiled++; first.push(`${n} ${kind}: ${old.on} → ${r.on}`); }
  }
  const all = (k: string, f: (r: Run) => boolean) => (kinds[k] ?? []).length > 0 && kinds[k].every(f), off = kinds['savunmadan gol'] ?? [];
  console.log('    ' + Object.entries(kinds).map(([k, v]) => `${k} ${v.length}`).join(', ')); check('eski kural bu şutlarda yakalanır', missed > 5, `savunmadan sekip giren ${off.length} şutun ${missed} tanesi isabetli sayılmamış`);
  check('savunmadan sekip giren şut bir isabettir, haritada goldür ve yolda sekmiştir', off.length > 20 && off.every((r) => scored(r) && says(r, 1, 'goal') && r.shot!.turned && r.shot!.foe === -1)); check('iki takımla ve iki kalede', new Set(off.map((r) => `${r.me.team} ${r.end}`)).size === 4);
  check('temiz gol ve kurtarış da birer isabet', all('temiz gol', (r) => scored(r) && says(r, 1, 'goal')) && all('kurtarış', (r) => says(r, 1, 'save'))); check('engellenen ve dışarı giden isabet değildir', all('engel', (r) => says(r, 0)) && all('dışarı ya da direk', (r) => says(r, 0))); check('savunmacının kendi kalesine golü kimsenin şutu değildir', all('kendi kalesine', (r) => r.goal!.by !== r.me && r.goal!.team === r.me.team && r.book.goals[0].own && !r.book.goals[0].shot && r.shot!.end !== 'goal' && says(r, +r.beaten)), `${kinds['kendi kalesine']?.length ?? 0} gol`);
  check('şuttan sonra kendi takımının bilerek oynadığı top girerse gol onu oynayanındır, ilk şutun değil', (kinds['yeniden oynanıp gol'] ?? []).every((r) => bare(r, r.again!) && says(r, +(r.saves > 0 || r.beaten))), `${again.length} gol`); for (const t of again) console.log('      ' + t);
  check('öteki şutların isabeti eskisi gibi', !spoiled, first.slice(0, 3).join(' | ')); check('top, zar, skor ve fırtına aynı', !unlike, `${N} şut`);
}

// ------------------------------------------------------------------
head('2. ELLE SÜRDÜRÜLEN ŞUTLAR  aynı şut iki kez sayılmaz, şut olmayan hiç sayılmaz');
{
  /** a metre in front of the line, away from the keeper, and in. Who has touched it last stays as it is */
  const into = ({ S, gk, end }: Lab) => { Object.assign(S.ball, { owner: null, x: end * (F.HX - 1), y: 0.6, z: gk.z > 0 ? -2 : 2, vx: end * 16, vy: 0, vz: 0, curl: 0, lift: 0 }); return true; };
  /** blocked, and by that no longer a shot; the same, and no keeper has been beaten by it before (off the post and back it would be on target already); or it has only been given another way and still is one */
  const dead = (L: Lab, e: Ev) => e.e === 'block' && !L.S.ball.shot, fresh = (L: Lab, e: Ev) => dead(L, e) && !L.S.stats.on[L.me.team], bent = (L: Lab, e: Ev) => e.e === 'block' && !!L.S.ball.shot, beaten = (e: Ev) => e.e === 'save' && !!e.by && !e.caught;
  /** another one of his side: he is not on the pitch here, so `mates` does not know him */ const mate = ({ S, me }: Lab) => S.ps[me.team * 11 + 10];
  /** not on target, and on the map it stays what it was before */ const stopped = (r: Run) => says(r, 0, r.shot?.post ? 'post' : 'block');
  const own = (r: Run) => !!r.goal?.own && r.goal.by === r.guard && r.book.goals[0].own && !r.book.goals[0].shot, CASES: [string, () => Turn, (r: Run) => boolean][] = [
    ['kaleci çeldi, yine de girdi: tek isabet', () => (L, e) => beaten(e) && into(L), (r) => scored(r) && r.saves === 1 && says(r, 1, 'goal')],
    ['savunmadan yön değiştirdi, kaleci çeldi, yine de girdi: tek isabet', () => { let was = false; return (L, e) => { was ||= bent(L, e); return was && beaten(e) && into(L); }; }, (r) => scored(r) && r.saves === 1 && says(r, 1, 'goal')],
    ['savunmaya, sonra kaleciye çarpıp girdi: tek isabet', () => (L, e) => { if (!dead(L, e)) return; L.S.ball.last = L.gk; L.S.ball.lastTeam = L.gk.team; return into(L); }, (r) => scored(r) && says(r, 1, 'goal')],
    ['kaleci yetişemedi, son adam yönünü değiştirdi, girdi: tek isabet', () => (L, e) => { const b = L.S.ball; if (e.e === 'kick' && b.shot) { b.shot.on = true; L.S.stats.on[L.me.team]++; /* what keeper.ts writes down when he dives past it */ } return bent(L, e) && into(L); }, (r) => scored(r) && says(r, 1, 'goal')],
    ['şut çoktan bitmişti, savunmacı kendi kalesine attı: isabet yok, şut haritada olduğu gibi kalır', () => (L, e) => { if (!fresh(L, e)) return; L.S.lastShot!.t -= 1.6; return into(L); }, (r) => own(r) && stopped(r)],
    ['ortada şut yokken kendi kalesine: isabet yok', () => (L, e) => { if (!fresh(L, e)) return; L.S.lastShot = null; return into(L); }, (r) => own(r) && stopped(r)],
    ['engellenen topu alıp kaleye taşıdı: gol onun, şut isabetli değil', () => (L, e) => { if (!fresh(L, e)) return; L.S.gain(L.me); return into(L); }, (r) => !!r.goal && !r.goal.own && r.goal.by === r.me && !r.book.goals[0].shot && stopped(r)],
    ['engellenen topu başka bir hücumcu şut olmadan oynadı, girdi: gol onun, ilk şut haritada olduğu gibi kalır', () => (L, e) => { if (!fresh(L, e)) return; L.S.ball.last = mate(L); L.S.ball.lastTeam = L.me.team; return into(L); }, (r) => bare(r, mate(r)) && stopped(r)],
    ['hakeme de çarptı, gol sayılmadı: isabet yok', () => (L, e) => { if (!fresh(L, e)) return; L.S.rules.refHit = L.me.team; return into(L); }, (r) => !r.goal && r.refused && !r.book.goals.length && says(r, 0, 'void')],
  ];
  // 1500 shots each, and more of them only while one of the two sides has not had it at one of the two goals
  for (const [name, turn, right] of CASES) { const runs: Run[] = [], ways = new Set<string>(); for (let n = 0; n < 1500 || (n < 6000 && ways.size < 4); n++) { const r = shoot(Sim, n, turn()); if (r.led) { runs.push(r); ways.add(`${r.me.team} ${r.end}`); } } const wrong = runs.filter((r) => !right(r)); check(name, !wrong.length && ways.size === 4, `${runs.length} şut${wrong.length ? `, ${wrong.length} yanlış, ilki: isabet ${wrong[0].on}, son ${wrong[0].shot?.end}, gol ${wrong[0].goal ? (wrong[0].goal.own ? 'kendi kalesine' : 'var') : 'yok'}` : ''}`); }
}

// ------------------------------------------------------------------
const LAB = process.argv[2] === 'lab'; head(`3. TAM MAÇLAR  ${LAB ? 'çalıştırılmadı' : 'eski ve yeni kural yan yana'}`);
if (!LAB) {
  const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'), /** always so many, and up to MOST while they have not shown what the old rule has missed */ MATCHES = 160, MOST = 480, GAMES = [Before, Sim]; W.window = W; let dice = new Rng(1); Math.random = () => dice.next();
  /** everything that can be told about a step, but shots on target */
  const pulse = (S: Sim) => { const b = S.ball, L = [b.x, b.y, b.z, b.vx, b.vy, b.vz, b.hot, b.curl, b.owner?.id ?? -1, b.last?.id ?? -1, b.shot ? 1 : 0, S.rng.s, ...S.meter, ...S.score, S.time, S.period, S.phaseT, S.count]; for (const p of S.ps) L.push(p.x, p.z, p.vx, p.vz, p.face, p.t, p.cool, +p.off); return L; };
  const told = (S: Sim) => JSON.stringify(S.events, (_, v) => (v && typeof v === 'object' && 'idx' in v ? v.id : v)), rest = (S: Sim) => JSON.stringify({ ...S.stats, on: 0 }), late: string[] = [], wrong: string[] = [], found: string[] = [], sum = { shots: 0, goals: 0, own: 0, so: 0, on: [0, 0], twice: 0 };
  let m = 0; for (; m < MATCHES || (m < MOST && !found.length); m++) {
    const human = m % 3 > 0, cfg = { half: 70, difficulty: [0.45, 0.76, 0.95, 0.62][m % 4], seed: 83300 + m, human, style: STYLES[1 + (m % 4)], extra: m % 5 === 0 }, pair = GAMES.map((G) => new G(cfg, [0.8, 0.8])), [old, now] = pair, I = newInput(), book = new Ledger(), was = [[0, 0], [0, 0]]; dice = new Rng(900 + m); const game: any = (W.__game = { S: now, ctl: {} }); (0, eval)(BOT);
    /** how often each shot has been counted, by the old rule and by the new one */ const counted = new Map<Shot, [number, number]>(), fail = (what: string) => { if (wrong.length < 9) wrong.push(`maç ${m}: ${what}`); }; for (const S of pair) S.setPhase('kickoff'); let same = true;
    for (let i = 0; i < 60 * 900 && now.phase !== 'full'; i++) {
      if (human) game.ctl.bot(I); const twin = structuredClone(I); old.step(DT, twin); now.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; const a = pulse(old), b = pulse(now); if (same && (a.some((v, k) => v !== b[k]) || told(old) !== told(now))) { same = false; late.push(`maç ${m}, adım ${i}`); }
      book.step(now); for (const t of [0, 1]) pair.forEach((S, k) => { const d = S.stats.on[t] - was[k][t]; if (!d) return; was[k][t] += d; const s = book.shots.findLast((s) => s.team === t); if (!s) return fail('şutsuz isabet'); const c = counted.get(s) ?? [0, 0]; c[k] += d; counted.set(s, c); });
      for (const S of pair) { S.events.length = 0; if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf(); }
    }
    if (now.phase !== 'full') fail('bitmedi'); if (rest(old) !== rest(now)) late.push(`maç ${m}: öteki istatistikler`);
    for (const s of book.shots) { const [a, b] = counted.get(s) ?? [0, 0], at = `${s.at.period}. devre ${s.at.m.toFixed(1)}`; if (b > 1) fail(`${at}: ${b} kez sayıldı`); if (s.on !== b > 0) fail(`${at}: haritada ${s.on}, oyunda ${b}`); if ((s.end === 'goal' || s.end === 'save') && b !== 1) fail(`${at}: ${s.end}, ama ${b} isabet`); if (a > 1) sum.twice++; if (a !== b) { if (s.end === 'goal' && s.turned && !a) found.push(`maç ${m}`); else if (a < 2) fail(`${at}: ${s.end}, ${a} → ${b}`); } }
    for (const t of [0, 1]) { const L = book.shots.filter((s) => s.team === t); if (L.length !== now.stats.shots[t] || L.filter((s) => s.on).length !== now.stats.on[t]) fail(`harita ${L.filter((s) => s.on).length}/${L.length}, oyun ${now.stats.on[t]}/${now.stats.shots[t]}`); if (now.score[t] !== book.goals.filter((g) => g.team === t).length) fail('gol sayısı'); sum.shots += L.length; sum.goals += now.score[t]; pair.forEach((S, k) => (sum.on[k] += S.stats.on[t])); }
    if (book.goals.some((g) => (g.own ? g.shot : g.shot && g.shot.end !== 'goal'))) fail('gol ile şutu'); sum.own += book.goals.filter((g) => g.own).length; sum.so += +!!now.so;
  }
  console.log(`    ${m} maç, ${sum.shots} şut, ${sum.goals} gol (kendi kalesine ${sum.own}), ${sum.so} seri penaltı; isabet ${sum.on[0]} → ${sum.on[1]}`); check('eski kural gerçek maçlarda da yakalanır', found.length > 0, `savunmadan sekip giren ${found.length} şut isabetsiz yazılmış: ${[...new Set(found)].slice(0, 6).join(', ')}; iki kez sayılan ${sum.twice}`);
  check('her golün ve kurtarışın şutu bir isabet, hiçbiri iki kez değil, harita ile oyun aynı', !wrong.length, wrong.slice(0, 4).join(' | ')); check('isabet dışında her adım, her olay ve her istatistik aynı', !late.length && sum.so > 0, late.slice(0, 4).join(' | '));
}
console.log(bad ? `\n${bad} HATA` : `\n${LAB ? 'LABORATUVAR' : 'HEPSİ'} GEÇTİ, ${(performance.now() / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1;
