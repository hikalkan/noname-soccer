// node tools/bootwin.ts [matches per level] - a boot wins the ball cleanly: what does the man feel who had it?
// 1. two men, one boot: it costs him his feet only when the bodies really meet, the harder the more often, and it is never a foul
// 2. whoever has long been running straight on is easier to time for a good rival; a man who has just turned is not, and on KOLAY nobody is
// 3. whole matches: often enough to be felt, seldom on the grass, soon back on his feet
// Every limit is checked; the exit code is 1 when one of them is broken.
import { Rng } from '../src/core/math.ts';
import { read } from '../src/game/ai.ts';
import type { Side } from '../src/game/people.ts';
import { RUB } from '../src/game/shoulder.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Pl } from '../src/game/types.ts';

const MATCHES = +(process.argv[2] ?? 12), DT = 1 / 60, hyp = Math.hypot, started = Date.now();
let broken = 0; const check = (what: string, ok: boolean, value: string) => { if (!ok) broken++; console.log(`${ok ? '  ok  ' : ' HATA '} ${what.padEnd(66)} ${value}`); };
const pc = (x: number) => `%${Math.round(100 * x)}`, share = <T>(a: T[], f: (x: T) => boolean) => a.filter(f).length / (a.length || 1), most = (a: number[]) => a.reduce((x, y) => Math.max(x, y), 0);
const staggers = (p: Pl) => /^(stumble|trip)/.test(p.clip), apart = (p: Pl, q: Pl) => hyp(p.x - q.x, p.z - q.z);

// ------------------------------------------------------------------ one boot
/** where the challenger comes from as the runner sees it: metres in front of him and to his side, the way he runs, and how fast the runner is */
interface Plot { ahead: number; side: number; vx: number; vz: number; run: number; /** the second team has the ball */ swap?: boolean; /** the pitch turned round */ flip?: boolean; /** somebody at the keyboard has it, on this level */ level?: number; /** seconds he has held his way */ calm?: number; /** the challenger is put two metres aside as soon as he has the ball: he never gets to the man */ aside?: boolean }
interface Take { won: boolean; foul: boolean; /** nearest the two came after that, up to the moment he lost his feet; and from then on, as long as he staggered */ near: number; through: number; /** he staggered or went down, and seconds until he was up */ trips: boolean; falls: boolean; down: number; /** both men, step by step */ way: number[] }
/** `a` runs up the pitch with the ball, `b` puts his boot in as soon as he is near enough. Nobody does anything else */
function boot(o: Plot, seed: number): Take {
  const human = o.level !== undefined, s = new Sim({ half: 600, difficulty: o.level ?? 0.76, seed, human }, [0.8, 0.8]), R = new Rng(seed * 13 + 5), u = o.flip ? -1 : 1, a = s.ps[o.swap ? 18 : 7], b = s.ps[o.swap ? 7 : 18], I = newInput(), r: Take = { won: false, foul: false, near: 9, through: 9, trips: false, falls: false, down: 0, way: [] };
  s.phase = 'play'; s.set = null; s.dir = o.swap ? [-u, u] : [u, -u]; for (const p of s.ps) { s.resetPl(p); p.off = p !== a && p !== b; } for (const p of [a, b]) Object.assign(p, { power: 1, speed: 1, skill: 0.8, think: 9, ph: R.next() });
  Object.assign(a, { x: 0, z: 0, vx: o.run * u, vz: 0, face: (u * Math.PI) / 2 }); Object.assign(b, { x: (o.ahead + R.range(-0.1, 0.1)) * u, z: (o.side + R.range(-0.1, 0.1)) * u, vx: o.vx * u, vz: o.vz * u }); b.face = Math.atan2(b.vx, b.vz); s.putBall(0.6 * u, 0); s.gain(a); a.ownT = 1; s.sinceKick = 2; if (human) s.ctrl = a; read(s);
  const go = s.tackle.bind(s, b, false), K = s.clinch, guide = K.guide.bind(K); s.tackle = s.slide = s.startKick = () => {}; s.skill = () => false; K.charge = () => false; I.mx = u;
  K.guide = (dt) => { const l = hyp(o.vx, o.vz); a.wx = Math.min(1, o.run / 5) * u; a.wz = 0; a.run = o.run > 5; b.wx = (o.vx / l) * u; b.wz = (o.vz / l) * u; b.run = l > 5; a.shuffle = b.shuffle = false; guide(dt); };
  let gone = false; for (let i = 0; i < 160; i++) {
    if (o.calm !== undefined && !r.won) s.dr.calm = o.calm; if (i && !gone) { go(); gone = b.state !== 'move'; } const up = a.state !== 'down'; s.step(DT, I); r.way.push(a.x * u, a.z * u, b.x * u, b.z * u);
    for (const e of s.events) { if (e.e === 'steal' && e.p === b) { r.won = true; if (o.aside) b.z += 2; } if (e.e === 'foul') r.foul = true; } s.events.length = 0; if (s.phase !== 'play') break; if (!r.won) continue;
    if (up) r.near = Math.min(r.near, apart(a, b)); if (a.state !== 'down') { if (r.down) break; continue; } r.down += DT; if (staggers(a)) { r.trips = true; r.through = Math.min(r.through, apart(a, b)); } else r.falls = true;
  }
  return r;
}
const film = (o: Plot, n = 200) => [1, -1].flatMap((m) => Array.from({ length: n }, (_, i) => boot({ ...o, side: o.side * m, vz: o.vz * m }, 4000 + i)));
const feet = (r: Take) => r.trips || r.falls;

console.log('1. Bir ayak');
{
  const scenes: Record<string, Plot> = {
    'yürüyene': { ahead: 1.8, side: 0.1, vx: -2, vz: 0, run: 1 }, 'koşana': { ahead: 2.5, side: 0.1, vx: -3, vz: 0, run: 5 }, 'depardakine': { ahead: 3.2, side: 0.2, vx: -5.5, vz: 0, run: 7.5 },
    'çaprazdan': { ahead: 2, side: 1.6, vx: -2, vz: -3.5, run: 5.5 }, 'yandan keserek': { ahead: 1.2, side: 1.6, vx: 0, vz: -4.5, run: 4 }, 'değmeden': { ahead: 3.2, side: 0.2, vx: -5.5, vz: 0, run: 7.5, aside: true },
  };
  const all = Object.fromEntries(Object.entries(scenes).map(([name, o]) => { const W = film(o).filter((r) => r.won); console.log(`  ${name.padEnd(16)} ${String(W.length).padStart(3)} temiz kapma: gövde değen ${pc(share(W, (r) => r.near <= RUB.GAP))}, sendeler ${pc(share(W, (r) => r.trips))}, düşer ${pc(share(W, (r) => r.falls))}, faul ${pc(share(W, (r) => r.foul))}`); return [name, W]; })), W = Object.values(all).flat(), lost = W.filter(feet), far = W.filter((r) => r.near > RUB.GAP);
  const [walks, runs, sprints] = ['yürüyene', 'koşana', 'depardakine'].map((k) => share(all[k], feet));
  check('gövdeler değmeden kimse ayağını yitirmez', far.length > 40 && lost.every((r) => r.near <= RUB.GAP), `${far.length} temassız kapma, ${lost.length} sarsılan en çok ${most(lost.map((r) => r.near)).toFixed(2)} m`); check('hız arttıkça daha sık sarsar', walks < 0.1 && runs > walks + 0.2 && sprints >= runs - 0.05 && sprints < 0.9, [walks, runs, sprints].map(pc).join(' < '));
  check('temiz kapma faul değildir', W.length > 500 && !W.some((r) => r.foul), `${W.length} kapma`); check('bazen yere düşer, çoğu kez ayakta kalır', share(W, (r) => r.falls) > 0.01 && share(W, (r) => r.falls) < 0.2 && share(all['depardakine'], (r) => r.falls) < 0.4, `${pc(share(W, (r) => r.falls))}, depardakine ${pc(share(all['depardakine'], (r) => r.falls))}`);
  check('çabuk toparlar', most(lost.filter((r) => !r.falls).map((r) => r.down)) < 0.65 && most(lost.filter((r) => r.falls).map((r) => r.down)) < 1.7, `sendeleyen ${most(lost.filter((r) => !r.falls).map((r) => r.down)).toFixed(2)} s, düşen ${most(lost.filter((r) => r.falls).map((r) => r.down)).toFixed(2)} s`); const inside = lost.filter((r) => r.trips).map((r) => r.through); check('sendelerken birbirinin içinden geçmezler', Math.min(...inside) > 0.5, `en yakın ${Math.min(...inside).toFixed(2)} m`);
  const o = scenes['koşana'], twice = film(o, 40), turned = film({ ...o, flip: true }, 40), other = film({ ...o, swap: true }).filter((r) => r.won), off = (A: Take[], B: Take[]) => most(A.flatMap((r, i) => r.way.length === B[i].way.length ? r.way.map((x, k) => Math.abs(x - B[i].way[k])) : [9]));
  check('aynı an iki kez aynı, saha dönünce de', off(twice, film(o, 40)) === 0 && off(twice, turned) < 1e-6, off(twice, turned).toExponential(0)); check('iki takım aynı kuralla sarsılır', Math.abs(share(other, feet) - runs) < 0.1, `${pc(runs)} / ${pc(share(other, feet))}`);
  const easy = film({ ...scenes['depardakine'], level: 0.45 }).filter((r) => r.won), hard = film({ ...scenes['depardakine'], level: 0.95 }).filter((r) => r.won); check('KOLAY klavyedeki adamı yere sermez, daha seyrek sarsar', easy.length > 100 && !easy.some((r) => r.falls) && share(easy, feet) < share(hard, feet) - 0.05, `${pc(share(easy, feet))} / ZOR ${pc(share(hard, feet))}`);
}

console.log('\n2. Düz koşan');
{
  const o: Plot = { ahead: 2.5, side: 0.1, vx: -3, vz: 0, run: 6.5 }, rate = (level: number, calm: number) => share(film({ ...o, level, calm }, 400), (r) => r.won), [easy, mid, hard] = [0.45, 0.76, 0.95].map((l) => [0, 0.35, 2].map((c) => rate(l, c)));
  console.log(`  ayağın topu aldığı pay (yeni döndü / 0,35 s / uzun süredir düz): KOLAY ${easy.map(pc).join(' / ')}, ORTA ${mid.map(pc).join(' / ')}, ZOR ${hard.map(pc).join(' / ')}`);
  check('yeni dönene karşı kimse daha isabetli değil', [easy, mid, hard].every((x) => x[0] === x[1]), 'aynı'); check('uzun süre düz koşanı iyi rakip daha iyi zamanlar', hard[2] > hard[0] + 0.03 && hard[2] < hard[0] + 0.2 && mid[2] >= mid[0], `ZOR ${pc(hard[0])} → ${pc(hard[2])}`); check('KOLAY aynı kalır', easy[2] === easy[0], pc(easy[0]));
}

console.log(`\n3. Maçlar (${MATCHES}'er, maç başına)`);
/** somebody at the keyboard as in whistles.ts */
function hand(seed: number) {
  const R = new Rng(seed), I = newInput(); let key: BtnName | '' = '', left = 0, wait = 30, n = 0; return (s: Sim, p: Pl, team: Side) => {
    const b = s.ball, own = b.owner === p, set = s.set?.taker === p, d = s.dir[team], dg = hyp(s.goalX(team) - p.x, p.z), o = b.owner && b.owner.team !== team ? b.owner : null, near = o ? apart(o, p) : 9; wait--; n++;
    if (n % 12 === 0) { let x = own || set ? d * 8 : (o ? o.x + o.vx * 0.3 : b.x + b.vx * 0.3) - p.x, z = own || set ? -p.z * (dg < 30 ? 1 : 0.15) + (R.next() - 0.5) * 6 : (o ? o.z + o.vz * 0.3 : b.z + b.vz * 0.3) - p.z; if (o && near < 1.9) { x = o.vx + (o.x - p.x) * 1.5; z = o.vz + (o.z - p.z) * 1.5; } const a = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4), go = hyp(x, z) > 0.4; I.mx = go ? Math.cos(a) : 0; I.mz = go ? Math.sin(a) : 0; I.sprint = R.chance(0.85); }
    if (!key && wait < 0) { const press = (k: BtnName, t: number) => { key = k; left = t; wait = t + 14; }; if (set) press(s.set!.kind === 'corner' ? 'lob' : 'pass', R.int(5, 22)); else if (own && dg < 22) press('shoot', R.int(16, 38)); else if (own && s.space(p.x, p.z, 1 - team) < 2.4 && R.chance(0.03)) press(R.pick(['pass', 'pass', 'through']), R.int(4, 16)); else if (o && near < 1.55 && R.chance(0.16)) press('tackle', R.chance(0.75) ? 5 : 40); else if (o && near < 3 && R.chance(0.01)) press('tackle', 34); }
    if (--left < 0) key = ''; for (const k of BTNS) { const q = I[k], on = key === k; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; } return I;
  };
}
/** a boot that has won the ball off somebody, and what became of that one while it was still on its way through */
interface Win { p: Pl; o: Pl; age: number; how: '' | 'temas' | 'sendeler' | 'düşer'; foul: boolean; d: number }
function matches(level: number, seats: readonly Side[]) {
  const wins: Win[] = []; let grass = 0; for (let i = 0; i < MATCHES; i++) {
    const s = new Sim({ half: 110, difficulty: level, seed: 61000 + i, human: true, style: STYLES[1 + (i % 4)], seats }, [0.8, 0.82]), H = [hand(3100 + i), hand(3700 + i)]; let open: Win[] = []; s.setPhase('kickoff');
    for (let t = 0; t < 40000 && s.phase !== 'full' && !s.so; t++) {
      const had = s.ball.owner; s.step(DT, s.people.all.map((c, k) => H[k](s, c.man, c.team)));
      for (const e of s.events) {
        if (e.e === 'steal' && had && had.team !== e.p.team && e.p.state === 'charge' && e.p.clip.startsWith('poke')) { const w: Win = { p: e.p, o: had, age: 0, how: '', foul: false, d: 0 }; open.push(w); wins.push(w); }
        if (e.e === 'tackle') { const w = open.find((q) => q.p === e.p && q.o === e.on && !q.how); if (w) { w.how = e.on.state !== 'down' ? 'temas' : staggers(e.on) ? 'sendeler' : 'düşer'; w.d = apart(e.p, e.on); if (w.how === 'düşer') grass += e.on.lock; } }
        if (e.e === 'foul') for (const w of open) if (w.p === e.by && w.o === e.on) w.foul = true;
      }
      s.events.length = 0; for (const w of open) w.age += DT; open = open.filter((w) => w.age < 0.5 && w.p.state === 'charge'); if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    }
  } return { wins, grass };
}
{
  const rows = ([['KOLAY', 0.45, [0]], ['ORTA', 0.76, [0]], ['ZOR', 0.95, [0]], ['2 KİŞİ', 0.76, [0, 1]]] as [string, number, Side[]][]).map(([name, level, seats]) => {
    const { wins, grass } = matches(level, seats), k = (h: Win['how']) => wins.filter((w) => w.how === h).length / MATCHES; console.log(`  ${name.padEnd(7)} temiz ayak ${(wins.length / MATCHES).toFixed(1)}: gövde değen ${(k('temas') + k('sendeler') + k('düşer')).toFixed(1)}, sendeler ${k('sendeler').toFixed(1)}, düşer ${k('düşer').toFixed(2)}, çimde ${(grass / MATCHES).toFixed(1)} s`); return { wins, grass };
  }), lost = (w: Win) => w.how === 'sendeler' || w.how === 'düşer', felt = rows.map((r) => share(r.wins, lost)), floor = rows.map((r) => share(r.wins, (w) => w.how === 'düşer')), all = rows.flatMap((r) => r.wins);
  check('temiz kapma maçta da hissedilir', felt.every((x) => x > 0.1 && x < 0.35), felt.map(pc).join(' / ')); check('çime düşen seyrektir', floor.every((x) => x < 0.08) && floor.some((x) => x > 0), floor.map(pc).join(' / ')); check('kimseyi oyundan uzun süre alıkoymaz', rows.every((r) => r.grass / MATCHES < 4), `maç başına çimde ${rows.map((r) => (r.grass / MATCHES).toFixed(1)).join(' / ')} s`);
  check('temassız kimse ayağını yitirmez', all.every((w) => !lost(w) || w.d <= RUB.GAP + 0.1), `en uzak ${most(all.filter(lost).map((w) => w.d)).toFixed(2)} m`); check('temiz kapan ayağa düdük çalmaz', !all.some((w) => w.foul), `${all.length} kapma`); check('KOLAY klavyedeki takımı yere sermez', !rows[0].wins.some((w) => w.how === 'düşer' && !w.o.team), `${rows[0].wins.filter((w) => !w.o.team).length} kapma`);
}
console.log(`\n${broken ? `${broken} sınır aşıldı` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`);
if (broken) process.exit(1);
