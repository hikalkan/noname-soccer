// node --experimental-transform-types tools/sprintprobe.ts [matches per way of running] - somebody holds an arrow and the sprint button: is it still his own man who runs?
// 1. the running track of tools/identity.ts, with the game changing men by itself and without: when, where and to whom he loses him  2. whole matches: how often the game takes a man out of a sprint, how far from the ball, and what for
import { Rng } from '../src/core/math.ts';
import { attack, LATE, stops } from '../src/game/intercept.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, N = Math.max(1, +(process.argv[2] ?? 4) || 4), far = (p: Pl, q: { x: number; z: number }) => Math.hypot(p.x - q.x, p.z - q.z), f1 = (x: number) => x.toFixed(1), f2 = (x: number) => x.toFixed(2); let bad = 0;
const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info && `  (${info})`}`); }, head = (t: string) => console.log('\n' + t);
const mid = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? NaN, least = (a: number[]) => Math.min(...a);

// ------------------------------------------------------------------
head('1. KOŞU PİSTİ  identity.ts ile aynı yerleşim, ok ileride, koşu tuşu basılı');
{
  /** the straight run of `legs` in identity.ts, `auto` = the game may give him another man by itself */
  const run = (idx: number, auto: boolean) => {
    const mate = idx === 5 ? 6 : 5, S = new Sim({ half: 600, difficulty: 0.76, seed: 11, human: true, seats: [0, 1] }, [0.8, 0.8]), p = S.ps[idx], q = S.ps[11 + idx], I = S.people.all.map(() => newInput()), me = S.people.all[0];
    S.set = null; S.setPhase('play'); for (const c of S.ps) { S.resetPl(c); c.off = !(c === p || c === q || !c.idx || c.idx === mate); c.think = 9; c.ph = 0; if (c.idx === mate) Object.assign(c, { x: -30 * S.dir[c.team], z: 25 * S.dir[c.team] }); }
    for (const c of S.people.all) c.auto = auto; me.man = p; S.people.all[1].man = q; Object.assign(q, { x: 30, z: 12 }); Object.assign(p, { x: 0, z: 0, face: Math.PI / 2 }); S.putBall(-30, -25); S.ball.lastTeam = 0; S.now = S.sinceKick = 5; S.tick = 4; I[0].mx = 1; I[0].sprint = true;
    let five = 9, twenty = 9, lost = ''; for (let i = 1; i < 400 && twenty === 9; i++) { S.step(DT, I); S.events.length = 0; if (five === 9 && p.x > 5) five = i * DT; if (p.x > 20) twenty = i * DT; if (!lost && me.man !== p) { const W = attack(S, 0); lost = `${f2(i * DT)} s, ${f1(p.x)} m sonra ${me.man.idx} numaraya; topa uzaklık ${f1(far(p, S.ball))} → ${f1(far(me.man, S.ball))} m, yetişme ${f2(stops(S, p, W))} → ${f2(stops(S, me.man, W))} s`; } } return { five, twenty, lost };
  };
  const ALL = Array.from({ length: 10 }, (_, i) => i + 1), on = ALL.map((c) => run(c, true)), off = ALL.map((c) => run(c, false)), line = (r: (typeof on)[0]) => `5 m ${f2(r.five)} s, 20 m ${r.twenty === 9 ? 'varamadı' : f2(r.twenty) + ' s'}`;
  for (const [i, c] of ALL.entries()) console.log(`  ${`${c} numara`.padEnd(10)} otomatik: ${line(on[i])}${on[i].lost && `, el değişti ${on[i].lost}`} | elle: ${line(off[i])}${off[i].lost && `, el değişti ${off[i].lost}`}`);
  check('oyuncu değişimi elle: adam hep onun, herkes 20 metreye varır', off.every((r) => !r.lost && r.twenty < 9)); check('on numaranın hepsi aynı adımda varır', off.every((r) => r.five === off[0].five && r.twenty === off[0].twenty), line(off[0])); check('otomatikte 20 metreye varmayan herkesin adamı elinden alınmış', on.every((r) => r.twenty < 9 || r.lost), `${on.filter((r) => r.lost).length}/${on.length} koşuda`);
}

// ------------------------------------------------------------------
head(`2. GERÇEK MAÇ  22 kişi, top onda değilken koşu tuşu hep basılı, koşu biçimi başına ${N} maç`);
{
  const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
  /** where somebody without the ball runs to */
  const WAYS: Record<string, (S: Sim, p: Pl) => [number, number]> = { 'topa doğru': (S, p) => [S.ball.x + S.ball.vx * 0.25 - p.x, S.ball.z + S.ball.vz * 0.25 - p.z], 'rakip kaleye': (S, p) => [S.goalX(0) - S.dir[0] * 12 - p.x, -p.z * 0.2], 'kendi kalesine': (S, p) => [-S.goalX(0) + S.dir[0] * 12 - p.x, -p.z * 0.2] };
  /** The game has given him another man: metres to the ball from the old one and the new one, seconds until either stops the attack, seconds since he chose the old one with the button, and whether a rival's pass was on its way, the ball was nobody's at all, he on his way to it and sooner there than any rival.
   *  All of it at the moment the game makes up its mind: the way of the ball may just have been read again */
  interface Taken { was: number; is: number; own: number; his: number; since: number; pass: boolean; loose: boolean; at: boolean; first: boolean }
  const all: Taken[] = []; for (const [way, to] of Object.entries(WAYS)) {
    const T: Taken[] = []; let secs = 0, asked = 0; for (let seed = 1; seed <= N; seed++) {
      const S = new Sim({ half: 60, difficulty: 0.76, seed, human: true, draw: true }, [0.8, 0.8]), R = new Rng(seed * 7), I = newInput(), me = S.people.all[0], step = me.step.bind(me); let key: BtnName | '' = '', left = 0, wait = 40, chose = -9; S.setPhase('kickoff');
      for (let i = 0; i < 60 * 600 && S.phase !== 'full'; i++) {
        const p = me.man, b = S.ball, own = b.owner === p || S.set?.taker === p, dg = Math.hypot(S.goalX(0) - p.x, p.z), [x, z] = own ? [S.goalX(0) - S.dir[0] * 5 - p.x, -p.z * 0.3] : to(S, p), l = Math.max(1, Math.hypot(x, z)), press = (k: BtnName, n: number) => { key = k; left = n; wait = n + 12; };
        I.mx = x / l; I.mz = z / l; I.sprint = true; wait--; if (!key && wait < 0) { if (own && (S.set || R.chance(0.03))) press(dg < 23 ? 'shoot' : 'pass', R.int(4, 30)); else if (!own && R.chance(0.008)) press('change', 3); } if (--left < 0) key = ''; for (const k of BTNS) hold(I, k, key === k);
        const free = S.phase === 'play' && !S.pk && !S.so && !own && p.idx > 0 && p.state === 'move' && b.owner?.team !== 0 && b.target?.team !== 0; if (free) secs += DT; if (I.change.pressed && free) asked++;
        let seen: Taken | null = null; const next = free ? me.next : null;
        me.step = (dt, J) => { if (next) { const W = attack(S, 0), dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz) || 1; seen = { was: d, is: far(next, b), own: stops(S, p, W), his: stops(S, next, W), since: S.now - chose, pass: !b.owner && !!b.target, loose: !b.owner && !b.target, at: (J.mx * dx + J.mz * dz) / d > 0.7, first: !b.owner && S.etaBall(p) < least(S.ps.filter((q) => q.team && !q.off).map((q) => S.etaBall(q))) }; } step(dt, J); };
        S.step(DT, I); S.events.length = 0; if (me.man !== p) { if (seen && me.man === next && !I.change.pressed && b.owner?.team !== 0 && b.target?.team !== 0) T.push(seen); chose = I.change.pressed ? S.now : -9; }
        if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
      }
    }
    all.push(...T); const L = T.filter((t) => t.loose), A = T.filter((t) => t.at); console.log(`  ${way.padEnd(15)} topsuz ${secs.toFixed(0)} s, Q ${asked} | oyun ${T.length} kez değiştirdi (dakikada ${f1((T.length / secs) * 60)}): rakip topluyken ${T.filter((t) => !t.pass && !t.loose).length}, rakip pası yoldayken ${T.filter((t) => t.pass).length}, top sahipsizken ${L.length}; topa koşarken ${A.length}`);
    if (T.length) console.log(`    topa uzaklık ortanca ${f1(mid(T.map((t) => t.was)))} → ${f1(mid(T.map((t) => t.is)))} m, en yakını ${f1(least(T.map((t) => t.was)))} m; yetişme ortanca ${f2(mid(T.map((t) => t.own)))} → ${f2(mid(T.map((t) => t.his)))} s; daha uzaktaki adama ${T.filter((t) => t.is > t.was).length}; sahipsiz topa 10 m içinden koşarken ${L.filter((t) => t.at && t.was < 10).length}; pistteki gibi yenisi de yetişemezken ${T.filter((t) => t.his > LATE).length}`);
  }
  check('oyun kimseyi 3 metre içindeki toptan almaz', all.every((t) => t.was > 2.7), `${all.length} değişim, en yakını ${f1(least(all.map((t) => t.was)))} m`); check('topa rakipten önce varacak adam elinden alınmaz', !all.some((t) => t.first), `${all.filter((t) => t.first).length}`); check('verdiği adam hep açıkça daha erken yetişir', all.every((t) => t.own - t.his > 1.7), `en az ${f2(least(all.map((t) => t.own - t.his)))} s`); check('Q ile seçilen adam 1.2 saniye onda kalır', all.every((t) => t.since > 1.15), `en kısası ${f2(least(all.map((t) => t.since)))} s`);
}

console.log(bad ? `\n${bad} HATA` : '\nTAMAM'); process.exit(bad ? 1 : 0);
