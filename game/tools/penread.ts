// node tools/penread.ts [örnek katsayısı] - penaltıda kim neyi görüyor: gizli nişan, tuş, tepki süresi, yanıltma, ayak oyunu, hafıza, iki kale, iki kişi. Aynı sayıyla hep aynı sonuç
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { lens } from '../src/game/penalty.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Input } from '../src/game/types.ts';

const N = Math.max(4, +(process.argv[2] ?? 16)), DT = 1 / 60, T0 = Date.now(), LV: [string, number][] = [['KOLAY', 0.45], ['ORTA', 0.76], ['ZOR', 0.95]];
let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); };
const head = (t: string) => console.log('\n' + t), pc = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0), share = <T>(a: T[], f: (x: T) => boolean) => pc(a.filter(f).length, a.length), mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
const row = (name: string, cells: (string | number)[]) => console.log(`  ${name}`.padEnd(46) + cells.map((c) => String(c).padStart(9)).join(''));

// ------------------------------------------------------------------ düzenek
/** a drawn match right before its shoot-out */
const series = (seed: number, d: number, o: { human?: boolean; seats?: (0 | 1)[] } = {}) => { const S = new Sim({ half: 110, difficulty: d, seed, human: o.human ?? true, seats: o.seats, style: STYLES[2] }, [0.8, 0.78]); S.score = [3, 3]; S.period = 2; S.time = S.len; S.phase = 'half'; S.next = 'shootout'; S.nextHalf(); S.events.length = 0; return S; };
/** the first kick of a shoot-out in which side t begins */
const first = (seed: number, d: number, t: 0 | 1, o: { human?: boolean; seats?: (0 | 1)[] } = {}) => { let S = series(seed * 64, d, o); for (let i = 1; S.set!.team !== t; i++) S = series(seed * 64 + i, d, o); return S; };
/** a penalty during the match for side t, `flip` = at the other end */
const spot = (seed: number, d: number, t: 0 | 1, flip: boolean, seats?: (0 | 1)[]) => { const S = new Sim({ half: 110, difficulty: d, seed, human: true, seats }, [0.8, 0.78]), I = [newInput(), newInput()]; if (flip) S.dir = [-1, 1]; S.setPhase('play'); S.set = null; S.dead('penalty', t, S.goalX(t) - S.dir[t] * F.SPOT, 0, 'foul'); for (let i = 0; i < 300 && S.phase !== 'setpiece'; i++) S.step(DT, I); S.events.length = 0; return S; };

/** arrow in the picture (-1, 0, 1) and the shot button. t = seconds since the whistle, left = seconds until the strike, 9 before the run-up */
type Hand = (t: number, left: number, S: Sim) => { x: number; d?: boolean };
const NONE: Hand = () => ({ x: 0 });
interface Shot { /** sides as the picture shows them: where the taker aimed, where the keeper went */ aim: number; side: number; goal: boolean; how: string; why: string; /** the computer's keeper had gone before the strike */ gone: boolean; /** metres he stood beside the middle when the taker could not change his mind any more; `shots` counts them towards his corner */ lean: number; /** he had stepped over when `kollayan` looked at his feet */ over: boolean; fine: boolean }
interface Rig { /** the ball goes to the other corner than all of his body has said */ slip?: boolean; /** between two steps */ each?: (S: Sim, t: number, left: number) => void }
const press = (S: Sim, I: Input, a: { x: number; d?: boolean }) => { const k = S.pk!, q = lens(k.end, k.lens), h = Math.atan2(q.lx - q.x, q.lz - q.z), b = I.shoot, d = !!a.d; I.mx = -Math.cos(h) * a.x; I.mz = Math.sin(h) * a.x; b.pressed = d && !b.down; b.released = !d && b.down; b.t = b.pressed ? 0 : b.t + DT; b.down = d; };
/** one kick from the whistle to its result */
function kick(S: Sim, taker: Hand, keeper: Hand, rig: Rig = {}): Shot {
  const k = S.pk!, e = k.end, I = [newInput(), newInput()], two = S.manned(1), own = S.setPhase, r: Shot = { aim: 0, side: 0, goal: false, how: '', why: '', gone: false, lean: 0, over: false, fine: false }; let t = 0, frozen = false, gone = false;
  if (rig.slip) S.setPhase = (p) => { own.call(S, p); if (p === 'play') k.aim = -k.aim || 1; };      // the last thing before boot meets ball: nobody can have seen it
  for (let i = 0; i < 900 && !r.how; i++) {
    const K = k.taker.kick, left = k.t >= 0 ? -k.t : K ? K.at - k.taker.t : 9; press(S, I[two ? k.taker.team : 0], (two || !k.taker.team ? taker : keeper)(t, left, S)); if (two) press(S, I[k.gk.team], keeper(t, left, S));
    S.step(DT, I); t += DT; rig.each?.(S, t, left); if (t < 1.46) r.over = Math.abs(k.gk.z) > 0.3; if (!frozen && K && k.taker.t >= 0) { frozen = true; r.lean = k.gk.z * e; r.gone = k.side !== null; } if (k.t >= 0 && !gone) { r.aim = k.aim * e; r.fine = k.fine; } if (k.gone && !gone) { gone = true; r.side = (k.side ?? 0) * e; }
    for (const v of S.events) { if (r.how) break; if (v.e === 'so') { r.how = v.how; r.goal = v.ok; } else if (!S.so && (v.e === 'goal' || v.e === 'save' || v.e === 'miss' || v.e === 'post')) { r.how = v.e; r.goal = v.e === 'goal'; } } S.events.length = 0; r.why = k.why;
  }
  S.setPhase = own; return r;
}
/** the next kick of the same shoot-out, false when it is over */
const next = (S: Sim) => { const k = S.pk, I = [newInput(), newInput()]; if (S.so!.won >= 0) return false; S.so!.t = 2.69; for (let i = 0; i < 9 && S.pk === k; i++) S.step(DT, I); S.events.length = 0; return S.pk !== k; };

// what a person at the ball does: the bar is let go in the green after 1.12 s, he may look around until 1.74 s, boot meets ball at 1.93 s
const bar = (t: number) => t >= 0.6 && t < 1.12, coin = (seed: number) => (new Rng(seed * 31 + 7).chance(0.5) ? 1 : -1);
const SHOTS: Record<string, (s: number) => Hand> = {
  'baştan beri köşeye bakan': (s) => (t) => ({ x: t > 0.2 ? s : 0, d: bar(t) }), 'basarken bakan': (s) => (t) => ({ x: t > 0.6 ? s : 0, d: bar(t) }), 'geç bakan': (s) => (t) => ({ x: t > 1.25 ? s : 0, d: bar(t) }),
  'yanıltan: önce öbür köşe': (s) => (t) => ({ x: t > 0.3 && t < 0.54 ? -s : t > 1.1 ? s : 0, d: bar(t) }), 'ortaya vuran': () => (t) => ({ x: 0, d: bar(t) }),
  'kısa basan': (s) => (t) => ({ x: t > 0.6 ? s : 0, d: t >= 0.6 && t < 0.94 }),
  'kaleciyi kollayan': (s) => { const seen: number[] = []; let to = 0; return (t, _, S) => { const k = S.pk!; seen.push(k.gk.z * k.end); if (!to && t > 1.7) { const z = seen[seen.length - 16]; to = Math.abs(z) > 0.3 ? -Math.sign(z) : s; } return { x: t > 1.75 ? to : 0, d: t >= 1.2 && t < 1.72 }; }; },      // a quarter of a second behind what the keeper's feet show
};
const KEEPS: Record<string, (s: number) => Hand> = {
  'bekleyen': () => NONE, 'erken yatan': (s) => (_, left) => ({ x: left < 0.75 ? s : 0 }), 'anında': (s) => (_, left) => ({ x: left < 0.06 ? s : 0 }), 'yanıltan: önce öbür yan': (s) => (_, left) => ({ x: left < 0.05 ? s : left < 0.75 && left > 0.15 ? -s : 0 }),
};
/** n first kicks of one kind */
const shots = (d: number, n: number, hand: (s: number) => Hand, rig?: Rig, seed = 1) => Array.from({ length: n }, (_, i) => { const s = coin(seed + i), r = kick(first(seed + i, d, 0), hand(s), NONE, rig); r.lean *= s; return r; }), keeps = (d: number, n: number, hand: (s: number) => Hand, rig?: Rig, seed = 1) => Array.from({ length: n }, (_, i) => kick(first(seed + i, d, 1), NONE, hand(coin(seed + i)), rig));
const LOOKS = Object.entries(SHOTS), zone = (x: number) => (Math.abs(x) < 0.3 ? 0 : Math.sign(x));

// ------------------------------------------------------------------
head('1. GİZLİ OLANI KİMSE BİLMEZ (aynı tohum, aynı beden, farklı gerçek)');
{
  let same = 0, n = 0, by: string[] = []; for (const [name, hand] of LOOKS) { let off = 0, m = 0; for (const [, d] of LV) { const a = shots(d, N * 2, hand), b = shots(d, N * 2, hand, { slip: true }); a.forEach((x, i) => { m++; if (x.side !== b[i].side) off++; }); } n += m; same += m - off; by.push(`${name.split(':')[0]} ${pc(off, m)}%`); }
  check('top öbür köşeye gitse de kaleci aynı yere gider', same === n, `${n} çift, kararı değişen: ${by.join(', ')} (önce köşeye bakanda 28%, ötekilerde 5-7%)`);
  let key = 0, keys = 0; for (const [, d] of LV) for (let i = 0; i < N * 4; i++) { const at = (down: boolean) => { const S = first(900 + i, d, 0), I = newInput(); for (let j = 0; j < 40; j++) { press(S, I, { x: 0, d: down && j > 12 }); S.step(DT, I); } return S.pk!.side; }; keys++; if (at(true) !== at(false)) key++; }
  check('basılan şut tuşu kaleciyi oynatmaz', key === 0, `${keys} çiftte ${key} (önce 192 çiftte 32)`);
  /** the button is down but his body stays where it is; or the body goes and no button is down */
  const pin = (z: (s: number) => number, hand: (s: number) => Hand) => LV.map(([, d]) => { let sw = 0; for (let i = 0; i < N * 6; i++) { const s = coin(300 + i), rig = (go: boolean): Rig => ({ each: (S, _, left) => { const k = S.pk!; if (k.t < 0) { k.gk.z = go && left < 0.75 ? z(s) * k.end : 0; k.gk.vz = 0; } } }), a = kick(first(300 + i, d, 1), NONE, NONE, rig(false)), b = kick(first(300 + i, d, 1), NONE, hand(s), rig(true)); if (zone(a.aim) !== zone(b.aim)) sw++; } return pc(sw, N * 6); });
  const blind = pin(() => 0, KEEPS['erken yatan']), body = pin((s) => s * 0.35, () => NONE);
  check('atıcı kalecinin tuşunu değil bedenini görür', blind.every((x) => x === 0) && body[2] > body[0] && body[2] > 8, `yalnız tuş: ${blind.join('/')}% köşe değiştirdi, yalnız adım: ${body.join('/')}% (KOLAY/ORTA/ZOR; önce 3/18/30 ve 0/0/0)`);
}

// ------------------------------------------------------------------
head('2. TEPKİ SÜRESİ (atıcı son anda öbür köşeye bakarsa kararı değişen kaleci, %)');
{
  const LATE = [0.05, 0.1, 0.15, 0.25, 0.35, 0.5, 0.7]; row('vuruştan kaç sn önce', LATE);
  const T = LV.map(([name, d]) => { const base = shots(d, N * 5, SHOTS['baştan beri köşeye bakan']), r = LATE.map((late) => { const turned = shots(d, N * 5, SHOTS['baştan beri köşeye bakan'], { each: (S, _, left) => { const k = S.pk!; if (left <= late + DT && left > late) k.aim = -k.aim; } }); return pc(turned.filter((x, i) => x.side !== base[i].side).length, turned.length); }); row(name, r); return r; });
  check('0,15 sn içinde olana kimse tepki veremez', T.every((r) => r.slice(0, 3).every((x) => x === 0))); check('erken dönüşü herkes fark eder', T.every((r) => r[6] > 0)); check('zor kaleci daha çabuk görür', T[2].reduce((a, b) => a + b) > T[0].reduce((a, b) => a + b));
}

// ------------------------------------------------------------------
head('3. SEN ATIYORSUN');
const A: Record<string, Shot[][]> = {};
{
  console.log(''.padEnd(48) + 'gol %  KOLAY ORTA ZOR      doğru köşe        baktığı yana kayma (m)'); for (const [name, hand] of LOOKS) { const T = (A[name] = LV.map(([, d]) => shots(d, N * 12, hand, undefined, 2000))), cell = (f: (s: Shot[]) => string | number) => T.map((s) => String(f(s)).padStart(5)).join(''); console.log(`  ${name}`.padEnd(54) + cell((s) => share(s, (x) => x.goal)) + '    ' + cell((s) => share(s, (x) => x.side === zone(x.aim))) + '    ' + T.map((s) => mean(s.map((x) => x.lean)).toFixed(2).padStart(6)).join('')); }
  const g = (n: string, l: number) => share(A[n][l], (x) => x.goal), hit = (n: string, l: number) => share(A[n][l], (x) => x.side === zone(x.aim)), L = [0, 1, 2], all = (n: string) => mean(L.map((l) => hit(n, l)));
  check('uzun bakan okunur, geç bakan saklar', all('baştan beri köşeye bakan') > all('geç bakan') + 6, `doğru köşe ortalama ${all('baştan beri köşeye bakan').toFixed(0)}% / ${all('geç bakan').toFixed(0)}%`); check('yanıltma kaleciyi ters adıma düşürür ama kesin değildir', all('yanıltan: önce öbür köşe') < all('baştan beri köşeye bakan') - 10 && L.every((l) => hit('yanıltan: önce öbür köşe', l) >= 8 && g('yanıltan: önce öbür köşe', l) <= 94), `doğru köşe ${L.map((l) => hit('yanıltan: önce öbür köşe', l)).join('/')}%`);
  check('kesin gol de umutsuz atış da yok', LOOKS.every(([n]) => L.every((l) => g(n, l) >= 30 && g(n, l) <= 94))); check('kolaydan zora kaleci iyileşir', LOOKS.every(([n]) => g(n, 0) + 4 >= g(n, 2)) && mean(LOOKS.map(([n]) => g(n, 0))) > mean(LOOKS.map(([n]) => g(n, 2))) + 6);
  const calm = (n: string) => A[n].flat().filter((x) => !x.gone).map((x) => x.lean), lean = calm('baştan beri köşeye bakan'), mid = calm('ortaya vuran'); check('okuduğunu ayaklarıyla belli eder', mean(lean) > 0.1 && mean(lean) < 0.35 && Math.abs(mean(mid)) < 0.08, `uzun bakışta ${mean(lean).toFixed(2)} m, bakış yokken ${mean(mid).toFixed(2)} m; koşu biterken`);
  const seen = A['kaleciyi kollayan'].flat(), over = seen.filter((x) => x.over), rest = seen.filter((x) => !x.over); check('sabırsız kaleci yer değiştirir, bunu gören kazanır ama emin olamaz', over.length > 8 && share(over, (x) => x.goal) > share(A['basarken bakan'].flat(), (x) => x.goal) && share(over, (x) => x.goal) < 97, `adım atmış görünene gol ${share(over, (x) => x.goal)}% (${over.length} atış), bekleyene ${share(rest, (x) => x.goal)}%`);
}

// ------------------------------------------------------------------
head('4. KALEDESİN');
{
  console.log(''.padEnd(48) + 'rakip gol %  KOLAY ORTA ZOR      doğru yan'); const T: Record<string, Shot[][]> = {}; for (const [name, hand] of Object.entries(KEEPS)) { T[name] = LV.map(([, d]) => keeps(d, N * 12, hand, undefined, 4000)); console.log(`  ${name}`.padEnd(60) + T[name].map((s) => String(share(s, (x) => x.goal)).padStart(5)).join('') + '    ' + T[name].map((s) => String(share(s, (x) => x.side === zone(x.aim))).padStart(5)).join('')); }
  const g = (n: string) => mean(T[n].map((s) => share(s, (x) => x.goal))), hit = (n: string) => mean(T[n].slice(1).map((s) => share(s, (x) => x.side === zone(x.aim)))); check('erken yatmak pahalı, doğru an ucuz', g('erken yatan') > g('anında') + 4 && hit('erken yatan') < hit('anında') - 5, `rakip golü ${g('erken yatan').toFixed(0)}% / ${g('anında').toFixed(0)}%`);
  check('kaleci de atıcıyı yanıltabilir ama kesin değildir', hit('yanıltan: önce öbür yan') > hit('anında') + 5 && T['yanıltan: önce öbür yan'].every((s) => share(s, (x) => x.goal) >= 15), `doğru yan ${hit('yanıltan: önce öbür yan').toFixed(0)}% / ${hit('anında').toFixed(0)}%`);
}

// ------------------------------------------------------------------
head('5. SERİ HAFIZASI (4. ve 5. atış, aynı yana giden %)');
{
  /** always the same picture side, or a new one every time; what the computer does about it from the fourth kick on */
  const learnt = (t: 0 | 1, hand: (s: number) => Hand, same: boolean, d: number) => { const r: number[] = []; for (let i = 0; i < N * 4; i++) { const S = series(7000 + i, d), n = [0, 0]; do { const team = S.pk!.taker.team, s = same ? -1 : coin(i * 40 + n[0] + n[1]), idle = kick(S, team === 0 ? (t ? SHOTS['ortaya vuran'] : hand)(s) : NONE, team ? (t ? hand : KEEPS.bekleyen)(s) : NONE); if (team === t && ++n[team] >= 4) r.push(t ? zone(idle.aim) : idle.side); else if (team !== t) n[team]++; } while (Math.min(...n) < 5 && next(S)); } return share(r, (x) => x === -1); };
  const k = LV.map(([, d]) => [learnt(0, SHOTS['geç bakan'], true, d), learnt(0, SHOTS['geç bakan'], false, d)]), t = LV.map(([, d]) => [learnt(1, KEEPS['anında'], true, d), learnt(1, KEEPS['anında'], false, d)]);
  row('kaleci: hep sola atana / karışık atana', k.map((x) => x.join('/'))); row('atıcı: hep sola yatana / karışık yatana', t.map((x) => x.join('/'))); check('kaleci hep aynı köşeyi öğrenir', mean(k.map((x) => x[0] - x[1])) > 8); check('atıcı hep aynı yana yatan kaleciden kaçar', mean(t.map((x) => x[1] - x[0])) > 3);
}

// ------------------------------------------------------------------
head('6. İKİ KALE, İKİ TAKIM, İKİ KİŞİ');
{
  const both = [false, true].map((flip) => Array.from({ length: N * 10 }, (_, i) => kick(spot(8000 + i, 0.76, 0, flip), SHOTS['baştan beri köşeye bakan'](coin(i)), NONE))), [a, b] = both, hit = both.map((s) => share(s, (x) => x.side === zone(x.aim))), goal = both.map((s) => share(s, (x) => x.goal));
  check('aynı tuş iki kalede aynı köşe', a.every((x, i) => Math.abs(x.aim - b[i].aim) < 1e-9 && zone(x.aim) === coin(i))); check('kaleci iki kalede aynı okur', Math.abs(hit[0] - hit[1]) <= 15 && Math.abs(goal[0] - goal[1]) <= 15, `doğru köşe ${hit.join('/')}%, gol ${goal.join('/')}%`);
  const pvp = ([0, 1] as const).flatMap((t) => [false, true].map((flip) => Array.from({ length: N * 3 }, (_, i) => kick(spot(8500 + i, 0.76, t, flip, [0, 1]), SHOTS['basarken bakan'](coin(i)), KEEPS['anında'](coin(i + 99)))))), key = (s: Shot[]) => s.map((x) => `${x.aim.toFixed(6)} ${x.side} ${x.fine}`).join();
  check('iki kişi: iki takım ve iki kalede aynı tuş aynı atış, aynı dalış', new Set(pvp.map(key)).size === 1, `gol ${pvp.map((s) => share(s, (x) => x.goal)).join('/')}%`); check('iki kişi: bilgisayar hiçbir karara karışmaz', pvp.flat().every((x, i) => x.why !== 'read' && x.why !== 'habit' && x.side === coin((i % (N * 3)) + 99)) && pvp.flat().every((x) => Math.abs(x.lean) < 0.25));
  const duo = [0, 0], did = [0, 0]; for (let i = 0; i < N * 2; i++) { const S = series(8800 + i, 0.76, { seats: [0, 1] }); let n = 0; do { const t = S.pk!.taker.team, r = kick(S, SHOTS['basarken bakan'](coin(i * 9 + (n >> 1))), KEEPS['anında'](coin(i * 9 + (n >> 1) + 500))); did[t]++; if (r.goal) duo[t]++; n++; } while (next(S)); } const p = duo.map((g, t) => pc(g, did[t])); check('iki kişilik seri iki takıma da aynı', Math.abs(p[0] - p[1]) <= 15, `gol ${p.join('/')}%, ${did.join('/')} atış`);
  const cpu = Array.from({ length: N * 10 }, (_, i) => kick(first(9000 + i, 0.76, (i & 1) as 0 | 1, { human: false }), NONE, NONE)), g = share(cpu, (x) => x.goal); check('bilgisayar bilgisayara karşı: iki tarafın da şansı var', g >= 45 && g <= 90, `gol ${g}%, doğru köşe ${share(cpu, (x) => x.side === zone(x.aim))}%`);
  const again = () => JSON.stringify([shots(0.76, 6, SHOTS['yanıltan: önce öbür köşe']), keeps(0.95, 6, KEEPS['yanıltan: önce öbür yan'])]); check('aynı tohum, aynı düello', again() === again());
}

// ------------------------------------------------------------------
head('7. BÜTÜN SERİ (sen köşeye atıyorsun, kalede rastgele yana anında)');
{
  const T = ['basarken bakan', 'kısa basan'].map((name) => LV.map(([, d]) => { const mine: boolean[] = [], his: boolean[] = []; for (let i = 0; i < N * 3; i++) { const S = series(6000 + i, d); let n = 0; do { const t = S.pk!.taker.team, s = coin(i * 50 + n++), r = kick(S, SHOTS[name](s), KEEPS['anında'](s)); (t ? his : mine).push(r.goal); } while (next(S)); } return [share(mine, (x) => x), share(his, (x) => x), mine.length]; }));
  row('', LV.map((l) => l[0])); row('gol %, yeşilde bırakan / rakip', T[0].map((x) => `${x[0]}/${x[1]}`)); row('gol %, kısa basan / rakip', T[1].map((x) => `${x[0]}/${x[1]}`)); const g = T[0].map((x) => x[0]), q = T[1].map((x) => x[0]);
  check('zorluk seri boyunca hissedilir', g[0] > g[1] && g[1] > g[2], g.join(' > ')); check('iyi zamanlama öder, kısa basış da umutsuz değildir', g.every((x, l) => x - q[l] >= 10 && q[l] >= 30), `${T[0].map((x) => x[2]).join('/')} atış`);
}
console.log(`\n${bad ? bad + ' HATA' : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exitCode = bad ? 1 : 0;
