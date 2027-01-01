// node --experimental-transform-types tools/quickrestart.ts [matches] - sıradan duran topta ritim: ne kadar erken başlıyor, kural ve yerleşim aynı mı, eski tuş vuruşa dönüşüyor mu. ÖNCE = aynı sim.ts, yalnız hiçbir duran top sıradan sayılmadan. Süreler maçın kendi saniyesi, sahneler (app.ts) hariç
// 1. aynı düdük, iki sürüm: herkes aynı yerde, kural mesafesi korunuyor, dizilme hep karartmanın içinde
// 2. dokunulmayanlar: kart, sert faul, baraj, avantaj dönüşü, son dakika, yakın kaçan şut, penaltı, korner, hakem atışı, taç bit bit aynı
// 3. autta yerde yatan ya da hareketi süren varken bekleme kısalmaz; hafif faul ve ofsaytta düdükten dizilişe her şey aynı
// 4. düğmeler: basılı kalan ve karanlıkta basılan sayılmaz, görür görmez basan hemen vurur, kimse basmazsa kimse vurmaz
// 5. bütün maçlar: bilgisayar, tek kişi, karşılıklı ve birlikte iki kişi, her birinden [matches], yoksa 30; aynı tohum ve tuşlarla iki kez aynı maç. Devre düdüğünün kestiği duran top sayılmaz
import { registerHooks } from 'node:module';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { LAW } from '../src/game/rules.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl, type SetKind, type SetPiece, type Why } from '../src/game/types.ts';

const T0 = Date.now(), DT = 1 / 60, GAMES = +(process.argv[2] ?? 30) /* in ten of each kind the computer has only three to five ordinary goal kicks */, hyp = Math.hypot; let bad = 0;
/** app.ts: from here on the picture goes dark, and so long after everybody has been put in his place it is all back */
const BLINK = 1.05, BACK = 0.32;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); }, s2 = (x: number) => x.toFixed(2);
const at = (L: number[], u: number) => [...L].sort((a, b) => a - b)[Math.floor((L.length - 1) * u)] ?? NaN, mean = (L: number[]) => L.reduce((a, x) => a + x, 0) / L.length, span = (L: number[]) => (L.length ? `${s2(at(L, 0))} / ${s2(at(L, 0.5))} / ${s2(at(L, 1))}` : '-');
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
/** `ordinary` = the restart both versions call an ordinary one; the one before does nothing with it */
type Game = typeof Sim; const RULE = 'this.quick = plain ? this.set : null;', MARK = '(this as any).ordinary = plain ? this.set : null;';
registerHooks({ load: (url, c, next) => { const r = next(url, c), before = url.endsWith('/sim.ts?before'); if (!before && !url.endsWith('/sim.ts?after')) return r; const source = String(r.source); if (source.split(RULE).length !== 2) throw Error('sim.ts: kural bulunamadı: ' + RULE); return { ...r, source: source.replace(RULE, before ? MARK : `${RULE} ${MARK}`) }; } });
const [Before, After] = await Promise.all(['before', 'after'].map(async (v) => ((await import(`../src/game/sim.ts?${v}`)) as { Sim: Game }).Sim)), ordinary = (S: Sim): SetPiece | null => (S as any).ordinary ?? null;
const print = (S: Sim) => [S.phase, S.phaseT, S.aiHold, S.rng.s, S.ball.x, S.ball.y, S.ball.z, ...S.ps.flatMap((p) => [p.x, p.z, p.vx, p.vz, p.face, p.t, p.state])].join();

// ------------------------------------------------------------------ one whistle, made to measure
/** `u` along the attack of the side that restarts, `w` to its right; what makes it something else than ordinary: card, how bad the foul was, an advantage before it, the last minute, the shot that missed. `over` = the time of the first half is up, and after the break the same side kicks off */
interface Scene { kind: SetKind; team: Side; u: number; w: number; why: Why; seed: number; sev?: number; card?: 1 | 2; back?: boolean; last?: boolean; over?: boolean; shot?: 'yakın' | 'uzak' | 'penaltı' }
function whistle(G: Game, c: Scene, seats?: readonly Side[]): Sim {
  const S = new G({ half: 600, difficulty: 0.76, seed: c.seed, human: !!seats, seats }, [0.8, 0.8]), d = S.dir[c.team], x = c.u * d, z = c.w * d, b = S.ball; S.phase = 'play'; S.phaseT = 5; S.time = 100; S.set = null; S.lastMinute = !!c.last; S.now = 50;
  const on = S.nearest(c.team, x, z, 1), by = S.nearest(1 - c.team, x, z, 1); S.putBall(x, z); b.lastTeam = by.team; if (c.why === 'foul') { S.foul = { by, on, sev: c.sev ?? 0.5, t: S.now - (c.back ? 1.2 : 0) }; S.shown = c.card ?? 0; if (c.card) S.rules.cards.push({ p: by, c: c.card, second: false }); }
  if (c.kind === 'goalkick') { S.putBall(-d * (F.HX + 0.2), c.shot === 'yakın' ? 5 : 14); b.vx = -d * 14; } if (c.shot) b.shot = { by, t: 0.5, on: false, fine: false, dist: 20, pen: c.shot === 'penaltı' };
  if (c.over) Object.assign(S, { addT: 0, over: 0, time: S.len, firstKick: 1 - c.team }); S.dead(c.kind, c.team, x, z, c.why); S.events.length = 0; return S;
}
const NONE = newInput(), until = (S: Sim, done: () => boolean, most = 400) => { let n = 0; for (; n < most && !done(); n++) S.step(DT, NONE); return n * DT; }, place = (G: Game, c: Scene, seats?: readonly Side[]) => { const S = whistle(G, c, seats), T = until(S, () => S.phase === 'setpiece'); return { S, T }; };
const SIDES = [0, 1] as const, SEEDS = [1, 2, 3], FREE = [[-40, 12], [-30, -25], [-22, 0], [-12, 18], [-4, -9], [0, 27], [4, -20]] as const, GOAL = -(F.HX - F.SIXX), all = (f: (team: Side, seed: number) => Scene[]) => SIDES.flatMap((team) => SEEDS.flatMap((seed) => f(team, seed)));
const fouls = all((team, seed) => FREE.map(([u, w]) => ({ kind: 'freekick', team, u, w, why: 'foul', seed }))), flags = all((team, seed) => FREE.map(([u, w]) => ({ kind: 'freekick', team, u, w, why: 'offside', seed }))), kicks = all((team, seed) => [3.6, -3.6].flatMap((w) => [undefined, 'uzak' as const].map((shot): Scene => ({ kind: 'goalkick', team, u: GOAL, w, why: '', seed, shot }))));

// ------------------------------------------------------------------ one whole match, and what is timed in it
/** the hands of tools/territory.ts */
class Hand {
  I = newInput(); private R: Rng; private key: BtnName | '' = ''; private left = 0; private wait = 30; constructor(seed: number) { this.R = new Rng(seed); }
  step(s: Sim, team: Side, p: Pl) {
    const { I, R } = this, b = s.ball, gx = s.goalX(team), own = b.owner === p, set = s.set?.taker === p, dg = hyp(gx - p.x, p.z), press = (k: BtnName, n: number) => { this.key = k; this.left = n; this.wait = n + 14; }; let x = own || set ? gx - p.x : b.x + b.vx * 0.25 - p.x, z = own || set ? -p.z * 0.3 : b.z + b.vz * 0.25 - p.z; const l = hyp(x, z) || 1; x /= l; z /= l; I.sprint = Math.sin(s.now + p.id) > -0.3;
    if (!this.key && --this.wait < 0) { if (set && s.phase !== 'play') press(s.set!.kind === 'corner' ? 'lob' : s.set!.kind === 'penalty' ? 'shoot' : 'pass', R.int(6, 28)); else if (own && dg < 22 && R.chance(0.1)) press('shoot', R.int(20, 34)); else if (own && R.chance(0.05)) press(R.pick(['pass', 'pass', 'through', 'lob']), R.int(4, 22)); else if (!own && b.owner && b.owner.team !== team && l < 5 && R.chance(0.08)) press(R.pick(['tackle', 'slide']), R.int(3, 30)); }
    I.mx = x; I.mz = z; if (--this.left < 0) this.key = ''; for (const k of BTNS) hold(I, k, this.key === k); return I;
  }
}
/** T = from the whistle or the line until it is struck, wait = until they stand there, look = from there until it is struck; by = somebody at the keyboard takes it, plain = an ordinary one */
interface Restart { kind: string; plain: boolean; by: boolean; T: number; wait: number; look: number }
/** Looks on after every step and times each restart up to its own kick. It ends with its own `set`: when the half is over before he strikes, the kick-off after the break is another kick, even if the same man takes it */
class Watch {
  all: Restart[] = []; private set: SetPiece | null = null; private r: Restart | null = null;
  step(S: Sim) {
    const s = S.set; if (S.phase === 'dead' && s && s !== this.set) { this.set = s; this.r = { kind: s.kind, plain: ordinary(S) === s, by: S.manned(s.team), T: 0, wait: 0, look: 0 }; return; }
    const { r, set } = this; if (!r) return; r.T += DT; if (S.phase === 'setpiece') r.look += DT; else if (S.phase === 'dead') r.wait += DT; if (S.events.some((e) => e.e === 'kick' && e.p === set!.taker)) this.all.push(r); if (s !== set) this.r = null;
  }
}
function match(G: Game, seed: number, seats: readonly Side[] | null) {
  const own = seats ?? [0], S = new G({ half: 80, difficulty: [0.45, 0.76, 0.95, 0.62][seed % 4], seed, human: !!seats, style: STYLES[1 + (seed % 4)], seats: own }, [0.8, 0.8]), hands = own.map((_, i) => new Hand(seed * 7 + i + 1)), idle = own.map(() => NONE), W = new Watch(); let h = 2166136261, jump = 0; S.setPhase('kickoff');
  for (let n = 0; n < 60 * 4000 && S.phase !== 'full'; n++) {
    const was = S.phase, spots = S.ps.map((p) => [p.x, p.z]), I = seats ? S.people.all.map((c, i) => hands[i].step(S, c.team, c.man)) : idle; S.step(DT, was === 'dead' || was === 'goal' || was === 'half' ? idle : I); W.step(S);
    if (was === 'dead' && S.phase === 'dead') S.ps.forEach((p, i) => { jump = Math.max(jump, hyp(p.x - spots[i][0], p.z - spots[i][1])); });
    for (const v of [S.ball.x, S.ball.z, S.rng.s, S.phaseT, S.ps[7].x, S.ps[18].z]) h = Math.imul(h ^ Math.round(v * 1e6), 16777619) >>> 0; S.events.length = 0; if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
  }
  return { all: W.all, h, jump, done: S.phase === 'full' };
}
type Played = ReturnType<typeof match>; interface Job { now: boolean; seed: number; seats: readonly Side[] | null }
// a worker only plays matches and stays here until it is sent away: everything below is for the main thread
if (!isMainThread) { parentPort!.on('message', (j: Job) => parentPort!.postMessage(match(j.now ? After : Before, j.seed, j.seats))); await new Promise(() => {}); }

console.log('1. AYNI DÜDÜK, AYNI YERLEŞİM');
{
  const wrong: string[] = [], near: number[] = [], gain = { faul: [] as number[], ofsayt: [] as number[], aut: [] as number[] }, dark: number[] = [];
  for (const [name, L] of [['faul', fouls], ['ofsayt', flags], ['aut', kicks]] as const) for (const c of L) {
    const a = place(Before, c), b = place(After, c), s = b.S.set!, spot = (S: Sim) => JSON.stringify([S.set!.taker.id, S.ball.x, S.ball.z, ...S.ps.filter((p) => p.idx).map((p) => [p.x, p.z, p.face])]); if (!ordinary(b.S)) wrong.push(`${name} sıradan sayılmadı ${c.u},${c.w}`); if (spot(a.S) !== spot(b.S)) wrong.push(`${name} ${c.team} ${c.u},${c.w}`); gain[name].push(a.T - b.T);
    for (const t of SIDES) { const p = a.S.gk(t), q = b.S.gk(t); if (hyp(p.x - q.x, p.z - q.z) > 0.01) wrong.push(`${name} kaleci ${t}`); }      // he thinks in every other step and has begun to correct his place already
    const foes = b.S.mates(1 - c.team).filter((p) => p.idx), box = name === 'aut'; near.push(...foes.map((p) => hyp(p.x - s.x, p.z - s.z))); if (box && foes.some((p) => Math.abs(p.x - s.x) < F.BOXX - F.SIXX && Math.abs(p.z) < F.BOXZ)) wrong.push('rakip ceza sahasında');
    const S = whistle(After, c); until(S, () => S.phaseT >= BLINK); dark.push(until(S, () => S.phase === 'setpiece')); const T = whistle(Before, c); until(T, () => T.phaseT >= BLINK); if (Math.abs(until(T, () => T.phase === 'setpiece') - dark.at(-1)!) > DT + 1e-9) wrong.push('karartma kaydı');
  }
  ok('vuran, top ve 20 saha oyuncusu birebir aynı yerde, kaleciler 1 cm içinde', !wrong.length, wrong.slice(0, 4).join(' | ') || `${fouls.length + flags.length + kicks.length} düdük, iki takım`); ok('rakip kural mesafesinde', Math.min(...near) >= LAW.AWAY, `en yakın ${s2(Math.min(...near))} m`);
  ok('herkes yerine yalnız ekran kapkarayken gider', at(dark, 0) > 0.27 && at(dark, 1) < 0.35, `karartma başladıktan ${s2(at(dark, 0))} ile ${s2(at(dark, 1))} s sonra`); ok('topun çıkışından dizilişe geçen süre yalnız autta kısaldı', at(gain.aut, 0) > 0.4 && at(gain.faul, 1) === 0 && at(gain.ofsayt, 1) === 0, `aut ${s2(mean(gain.aut))}, faul ${s2(mean(gain.faul))}, ofsayt ${s2(mean(gain.ofsayt))} s`);
}

console.log('\n2. DOKUNULMAYANLAR');
{
  const foul = { kind: 'freekick', u: -10, w: 8, why: 'foul' } as const, CASES: [string, Omit<Scene, 'team' | 'seed'>][] = [['sarı kart', { ...foul, card: 1, sev: 1 }], ['kırmızı kart', { ...foul, card: 2, sev: 1.4 }], ['sert faul', { ...foul, sev: 0.7 }], ['avantajdan dönüş', { ...foul, back: true }], ['son dakika', { ...foul, last: true }], ['ortaya açılan serbest vuruş', { ...foul, u: 14, w: 20 }], ['barajlı serbest vuruş', { ...foul, u: 28, w: 6 }],
    ['ceza sahasında endirekt', { ...foul, u: 38, w: 5, why: 'backpass' }], ['yakından kaçan şut', { kind: 'goalkick', u: GOAL, w: 3.6, why: '', shot: 'yakın' }], ['kaçan penaltı', { kind: 'goalkick', u: GOAL, w: 3.6, why: '', shot: 'penaltı' }], ['son dakikada aut', { kind: 'goalkick', u: GOAL, w: 3.6, why: '', last: true }], ['korner', { kind: 'corner', u: F.HX - 0.35, w: F.HZ - 0.35, why: '' }], ['penaltı', { ...foul, kind: 'penalty', u: F.HX - F.SPOT, w: 0 }], ['hakem atışı', { kind: 'drop', u: 5, w: 5, why: 'ref' }], ['taç', { kind: 'throwin', u: 5, w: F.HZ, why: '' }]];
  for (const [name, c] of CASES) { let parted = '', none = 0; for (const team of SIDES) for (const seed of SEEDS) for (const seats of [undefined, [0], [0, 1]] as const) { const o: Scene = { ...c, team, seed }, a = whistle(Before, o, seats), b = whistle(After, o, seats); let on = false; for (let i = 0; i < 480 && !parted; i++) { a.step(DT, NONE); b.step(DT, NONE); on ||= b.phase === 'play'; if (print(a) !== print(b)) parted = `${team} ${seed} adım ${i}`; } if (!seats && !on) none++; } ok(name, !parted && !none, parted || (none ? `${none} kez oyuna dönülmedi` : '18 kez, 8 s boyunca bit bit aynı')); }
}

console.log('\n3. GÖRÜLECEK BİR ŞEY VARKEN');
{
  const busy = (what: (S: Sim, p: Pl) => void) => kicks.map((c) => { const S = whistle(After, c), p = S.ps[(1 - c.team) * 11 + 6]; what(S, p); return until(S, () => { p.t = 0.1; return S.phase === 'setpiece'; }); }), full = place(Before, kicks[0]).T;
  const down = busy((S, p) => { S.setState(p, 'down', 'fall'); p.lock = 9; }), push = busy((S, p) => S.setState(p, 'emote', 'push')); ok('autta yerde yatan varken eskisi kadar beklenir', at(down, 0) >= full - 1e-9, `${s2(at(down, 0))} s`); ok('hareketi bitmemiş biri varken de', at(push, 0) >= full - 1e-9, `${s2(at(push, 0))} s`);
  const L = [...fouls, ...flags], same = L.filter((c) => { const a = whistle(Before, c), b = whistle(After, c); for (let i = 0; i < 400 && b.phase === 'dead'; i++) { a.step(DT, NONE); b.step(DT, NONE); if (b.phase === 'dead' && print(a) !== print(b)) return false; } return a.phase === 'setpiece' && b.phase === 'setpiece'; }).length; ok('hafif faul ve ofsayt: düdükten dizilişe düşüş, itiraz ve işaret aynı', same === L.length, `${same} / ${L.length} sahne bit bit aynı`);
}

// ------------------------------------------------------------------ fingers
console.log('\n4. DÜĞMELER');
{
  type Press = (t: number, S: Sim) => boolean; /** what app.ts lets through: nothing at all while the ball is dead. `t` = s since the whistle; returns when it was struck, s since they stand there, -1 = not at all */
  const KEYS = ['pass', 'through', 'shoot', 'lob'] as const, play = (G: Game, c: Scene, key: BtnName, press: Press, sec: number, seen?: (S: Sim) => void) => { const S = whistle(G, c, [c.team]), I = newInput(), idle = newInput(); let ready = -1; for (let i = 0; i < sec * 60; i++) { hold(I, key, press(i * DT, S)); const was = S.phase; S.step(DT, was === 'dead' ? idle : I); if (was === 'dead' && S.phase === 'setpiece') ready = i; if (S.phase === 'setpiece') seen?.(S); if (S.events.some((e) => e.e === 'kick' && e.p.team === c.team)) return (i - ready) * DT; S.events.length = 0; if (was === 'setpiece' && S.phase !== was) break; } return -1; };
  const L = [...fouls, ...kicks].filter((c) => c.seed === 1), runs = (G: Game, press: Press, sec = 6, keys: readonly BtnName[] = KEYS, seen?: (S: Sim) => void) => L.flatMap((c) => keys.map((k) => play(G, c, k, press, sec, seen))), hits = (r: number[]) => r.filter((t) => t >= 0).length, set = (S: Sim) => (S.phase === 'setpiece' ? S.phaseT : -1);
  const held = runs(After, () => true, 5), early = (t: number): Press => (_, S) => set(S) >= t && set(S) < t + 0.6, dark = [0, 0.05, 0.1, 0.15].flatMap((t) => runs(After, early(t), 5)), old = runs(Before, early(0), 5), mash = runs(After, (t) => t < 0.9 && Math.floor(t * 12) % 2 === 0, 5), none = runs(After, () => false, 9, ['pass']);
  ok('düdükten beri basılı kalan tuş vurmaz', !hits(held), `${held.length} deneme`); ok('karanlıkta basılan tuş vurmaz, basılı tutulsa da', !hits(dark), `${dark.length} deneme; önce ${hits(old)}/${old.length} vururdu`); ok('oyundan kalan tuş dövme vurmaz', !hits(mash), `${mash.length} deneme`); ok('kimse basmazsa 9 s boyunca kimse vurmaz', !hits(none), `${none.length} deneme`);
  const again = runs(After, (_, S) => (set(S) >= 0 && set(S) < 0.3) || (set(S) > 0.45 && set(S) < 0.55), 5); ok('bırakıp yeniden basınca vurur', hits(again) === again.length, `${again.length} deneme, dizilişten ${s2(at(again, 1))} s sonra en geç`);
  const fast = runs(After, (_, S) => set(S) >= 0.21 && set(S) < 0.29, 5); ok('görüntü gelince basan hemen vurur', hits(fast) === fast.length && at(fast, 1) < 0.95, `${fast.length} deneme, dizilişten ${s2(at(fast, 0))} ile ${s2(at(fast, 1))} s sonra`);
  let looks = 0, off = 0; runs(After, () => false, 3, ['pass'], (S) => { const s = S.set!, t = s.taker, me = S.me; if (S.phaseT < 0.2) return; looks++; const d = hyp(t.x - s.x, t.z - s.z), turned = Math.cos(t.face - Math.atan2(s.x - t.x, s.z - t.z)); if (me.man !== t || t.state !== 'move' || hyp(t.vx, t.vz) > 0.01 || d < 1.5 || d > 3 || turned < 0.99 || !me.aimAt) off++; });
  ok('tuş sayıldığında atıcı topun arkasında durur, pas halkası yanar', looks > 1000 && !off, `${looks} adımda ${off} eksik`);
}

// ------------------------------------------------------------------ whole matches, before and now
console.log(`\n5. ${GAMES * 4} MAÇ, ÖNCE VE ŞİMDİ`);
{
  // what is counted down there: the same foul with the same man at the ball, once in the middle of the half and once with the time up, when he kicks off after the break instead
  const count = (G: Game, c: Scene) => { const S = whistle(G, c), W = new Watch(), man = (S.set!.taker = S.ps[c.team * 11 + 9]); let half = false, kicked = false; W.step(S); for (let i = 0; i < 600 && !kicked; i++) { S.step(DT, NONE); W.step(S); kicked = S.events.some((e) => e.e === 'kick' && e.p === man); S.events.length = 0; if (S.phase === 'half') { half = true; S.nextHalf(); } } return { half, kicked, all: W.all }; };
  const games = [Before, After], cut = games.flatMap((G) => fouls.map((c) => count(G, { ...c, over: true }))), full = games.flatMap((G) => fouls.map((c) => count(G, c)));
  ok('devrenin kestiği duran top, santrayı aynı adam atınca sayılmaz', cut.every((r) => r.half && r.kicked && !r.all.length), `${cut.length} sahne`); ok('aynı duran top kesilmezse kendi vuruşuyla bir kez sayılır', full.every((r) => !r.half && r.kicked && r.all.length === 1 && r.all[0].wait > 1.3 && r.all[0].look > 0), `${full.length} sahne`);

  /** every match to the next worker that has nothing to do. One that goes away without an answer is an error, not a wait without an end */
  const pool = async (jobs: Job[]) => {
    const out: Played[] = Array(jobs.length); let n = 0; await Promise.all(Array.from({ length: Math.max(1, Math.min(6, jobs.length, availableParallelism() - 2)) }, () => new Promise<void>((done, fail) => {
      const w = new Worker(new URL(import.meta.url)); let i = 0; const go = () => { if (n >= jobs.length) { done(); void w.terminate(); } else w.postMessage(jobs[(i = n++)]); }; w.on('error', fail); w.on('exit', (code) => fail(Error(`işçi yanıt vermeden kapandı: ${code}`))); w.on('message', (r: Played) => { out[i] = r; go(); }); go();
    }))); return out;
  };
  const MODES = [['bilgisayar', null], ['tek kişi', [0]], ['karşılıklı', [0, 1]], ['birlikte', [0, 0]]] as const, jobs = (now: boolean, games = GAMES) => MODES.flatMap(([, seats], m) => Array.from({ length: games }, (_, i): Job => ({ now, seed: 7100 + m * 100 + i, seats }))), N = MODES.length * GAMES;
  const played = await pool([...jobs(false), ...jobs(true), ...jobs(true, 1)]), was = played.slice(0, N), now = played.slice(N, 2 * N), again = played.slice(2 * N), of = (M: Played[], f: (r: Restart) => boolean) => M.flatMap((m) => m.all).filter(f), T = (L: Restart[]) => L.map((r) => r.T);
  ok('hepsi sonuna kadar oynandı', [...was, ...now].every((m) => m.done)); ok('aynı tohum ve tuşlarla iki kez birebir aynı maç, her biçimde', again.every((r, m) => r.h === now[m * GAMES].h), MODES.map(([n]) => n).join(', '));
  console.log('       topun ölmesinden vuruşa, s (en az / orta / en çok)');
  for (const [name, kind, least] of [['serbest vuruş', 'freekick', 0.4], ['aut', 'goalkick', 0.8]] as const) { const a = of(was, (r) => r.kind === kind && r.plain && !r.by), b = of(now, (r) => r.kind === kind && r.plain && !r.by), save = mean(T(a)) - mean(T(b)); ok(`sıradan ${name}, bilgisayar atar: belirgin erken`, a.length > 5 && b.length > 5 && save > least, `önce ${span(T(a))}, şimdi ${span(T(b))}; ortalama ${s2(mean(T(a)))} → ${s2(mean(T(b)))} (${a.length}, ${b.length})`); }
  for (const [name, kind] of [['serbest vuruş', 'freekick'], ['aut', 'goalkick']] as const) { const a = of(was, (r) => r.kind === kind && r.plain && r.by), b = of(now, (r) => r.kind === kind && r.plain && r.by); console.log(`       sıradan ${name}, kişi atar: dizilişe kadar ${span(a.map((r) => r.wait))} → ${span(b.map((r) => r.wait))} (${a.length}, ${b.length})`); }
  const calm = of(now, (r) => r.plain && !r.by).map((r) => r.look - BACK); ok('görüntü geldikten sonra rakibe yerini almaya vakit kalır', at(calm, 0) > 0.6, `top ayaktan çıkana dek en az ${s2(at(calm, 0))} s`);
  const other = (M: Played[]) => of(M, (r) => !r.plain && !r.by && r.kind !== 'throwin' && r.kind !== 'drop').map((r) => r.wait), a = other(was), b = other(now); ok('sıradan olmayanların beklemesi aynı', Math.abs(at(a, 0) - at(b, 0)) < 1e-9 && Math.abs(at(a, 1) - at(b, 1)) < 1e-9, `${span(a)} → ${span(b)} (${a.length}, ${b.length})`); const hop = Math.max(...now.map((m) => m.jump)); ok('top ölüyken kimse ışınlanmaz', hop < 0.25, `adımda en çok ${s2(hop)} m`);
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
