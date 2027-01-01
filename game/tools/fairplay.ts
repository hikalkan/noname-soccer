// node tools/fairplay.ts - does the computer's man on the ball make anything of a defender he has shaken off?
// He used to stop running as soon as anybody was within 2.6 m, also somebody at his back: whoever had been beaten caught up with a man at a jog and took the ball after all.
// 1. the look itself: a man at his back, one in his way, both, on every level and for both teams. In his way still means short steps
// 2. what comes of it, one against one, on seeds and ends of the pitch reaction.ts does not use: how he runs with the rival at his back, and who wins the ball
// BEFORE is what this very file measured when everybody near him counted. The exit code is 1 when a limit is broken
import { Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, N = 1000, pc = (x: number) => `%${Math.round(100 * x)}`; let broken = 0;
const check = (what: string, ok: boolean, value: string) => { if (!ok) broken++; console.log(`${ok ? '  ok  ' : ' HATA '} ${what.padEnd(62)} ${value}`); };
/** only these men are on the pitch, `flip` = the teams have changed ends */
function pitch(difficulty: number, seed: number, human: boolean, on: number[], flip = false) {
  const s = new Sim({ half: 600, difficulty, seed, human }, [0.8, 0.8]); s.phase = 'play'; s.set = null; if (flip) s.dir = [-1, 1]; for (const p of s.ps) { s.resetPl(p); p.off = !on.includes(p.id); } return s;
}

console.log('1. Bakış');
/** does he sprint? `men` = metres in front of him: there they stand in his way, below 0 they come after him at his own pace; `own` = seconds he has had the ball */
function sprints(level: number, team: 0 | 1, human: boolean, men: number[], own = 1) {
  const foes = men.map((_, i) => (1 - team) * 11 + 6 + i), s = pitch(level, 3, human, [team * 11 + 7, ...foes]), a = s.ps[team * 11 + 7], d = s.dir[team];
  [a, ...foes.map((i) => s.ps[i])].forEach((p, i) => Object.assign(p, { x: (-20 + (i ? men[i - 1] : 0)) * d, z: i * 0.1, vx: i && men[i - 1] > 0 ? 0 : 6 * d, wx: d, face: (Math.PI / 2) * d })); s.putBall(a.x + 0.6 * d, a.z); s.gain(a); a.ownT = own; a.think = 9; if (human) s.ctrl = s.ps[foes[0]];
  for (let i = 0; i < 2; i++) s.step(DT, newInput()); return a.run;
}
const SIDES = [['KOLAY', 0.45, 1, true], ['ORTA', 0.76, 1, true], ['ZOR', 0.95, 1, true], ['1. takım', 0.76, 0, false], ['2. takım', 0.76, 1, false]] as const;
const all = (what: string, men: number[], want: boolean) => { const got = SIDES.map(([, l, t, h]) => sprints(l, t, h, men)); check(what, got.every((x) => x === want), SIDES.map(([n], i) => `${n} ${got[i] ? 'koşar' : 'kısa adım'}`).join(', ')); };
all('adam sırtında kaldı: koşup uzaklaşır', [-1.7], true); all('adam yolunda: top ayağında, kısa adım', [1.7], false); all('biri sırtında, öteki yolunda: yine kısa adım', [-1.7, 1.7], false);
{ const [easy, hard] = [0.45, 0.95].map((l) => sprints(l, 1, true, [-1.7], 0.2)); check('KOLAY topu alınca yine önce soluklanır', !easy && hard, `KOLAY ${easy ? 'koşar' : 'bekler'}, ZOR ${hard ? 'koşar' : 'bekler'}`); }

console.log(`\n2. Teke tek (her satır ${N} mücadele, 0.76)`);
const BEFORE = { won: [0.76, 0.82, 0.77, 0.8], ran: 0.3, lost: 1 };
/** won = the defender's share; and with the rival at his back: steps, sprinting ones, balls lost within half a second */
function duels(swap: boolean, flip: boolean) {
  let won = 0, kept = 0, back = 0, ran = 0, lost = 0; for (let i = 0; i < N; i++) {
    const s = pitch(0.76, 20000 + i, false, [7, 18], flip), a = s.ps[swap ? 18 : 7], b = s.ps[swap ? 7 : 18], d = s.dir[a.team]; let behind = -99;
    a.x = -26 * d; a.z = (i % 5) - 2; b.x = (-20 + (i % 3)) * d; b.z = a.z + ((i % 7) - 3); a.face = (Math.PI / 2) * d; b.face = -a.face; s.putBall(a.x + 0.6 * d, a.z); s.gain(a);
    for (let k = 0; k < 480 && s.phase === 'play'; k++) {
      const dx = b.x - a.x, dz = b.z - a.z, own = s.ball.owner === a; if (own && a.state === 'move' && hyp(dx, dz) < 2.6 && dx * a.wx + dz * a.wz < -0.5) { back++; behind = k; if (a.run) ran++; }
      s.step(DT, newInput()); s.events.length = 0; if (own && s.ball.owner !== a && !a.kick && k - behind < 30) lost++;
      if (s.ball.owner === b) { won++; break; } if (a.kick || (a.x * d > 14 && s.ball.owner === a)) { kept++; break; }
    }
  }
  return { won: won / (won + kept), back, ran, lost };
}
const R = [duels(false, false), duels(true, false), duels(false, true), duels(true, true)], sum = (k: 'back' | 'ran' | 'lost') => R.reduce((n, r) => n + r[k], 0), won = R.map((r) => r.won), ran = sum('ran') / sum('back'), lost = (60 * sum('lost')) / sum('back');
check('sırtındaki adamdan koşarak uzaklaşır', ran > 0.9, `koştuğu süre ${pc(BEFORE.ran)} → ${pc(ran)}`);
check('geçilen savunmacı topu daha zor geri alır', lost < 0.8 * BEFORE.lost, `saniyede kayıp ${BEFORE.lost} → ${lost.toFixed(2)}`);
check('savunma yine işe yarar ama hep kazanmaz', won.every((x) => x > 0.5 && x < 0.8), `savunan kazanır ${BEFORE.won.map(pc).join(' / ')} → ${won.map(pc).join(' / ')}`);
check('iki takım ve iki yön birbirine yakın', Math.max(...won) - Math.min(...won) < 0.1, `en büyük fark ${pc(Math.max(...won) - Math.min(...won))}`);
console.log(broken ? `\n${broken} sınır aşıldı` : '\nhepsi sınırların içinde'); if (broken) process.exit(1);
