// node tools/beginner.ts [games per level] [difficulty ...] — keyboard play with a reaction delay, no skill moves
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName } from '../src/game/types.ts';

const games = +(process.argv[2] ?? 12);
const levels = process.argv.length > 3 ? process.argv.slice(3).map(Number) : [0.45, 0.76, 0.95];
const step = 1 / 60;
const round = (v: number) => +v.toFixed(2);

for (const difficulty of levels) for (const sprint of [false, true]) {
  const total = { wins: 0, draws: 0, gf: 0, ga: 0, shots: 0, against: 0, passes: 0, complete: 0, taken: 0, time: 0 };
  const speed: number[][] = [[], []], pressure: number[] = [];
  for (let i = 0; i < games; i++) {
    const rival = 1 + i % 4;
    const s = new Sim({ half: 110, seed: 770 + i, difficulty, human: true, style: STYLES[rival] },
      [0.8, 0.8 + (difficulty < 0.6 ? -0.05 : difficulty > 0.85 ? 0.05 : 0)]);
    const input = newInput();
    s.setPhase('kickoff');
    let button: BtnName | '' = '', left = 0, next = 0, choice = 0, owner = -1, free = 0;
    for (let tick = 0; tick < 36000 && s.phase !== 'full' && !s.so; tick++) {
      const p = s.ctrl, b = s.ball, own = b.owner === p, set = s.set?.taker === p && s.set.ready;
      const near = Math.min(...s.ps.filter(q => q.team && !q.off).map(q => Math.hypot(q.x - p.x, q.z - p.z)));
      if (s.phase === 'play' && b.owner?.idx && b.owner.state === 'move') {
        const o = b.owner;
        speed[o.team].push(Math.hypot(o.vx, o.vz));
        if (o.team === 0 && owner !== o.id) { owner = o.id; free = 0; }
        if (o.team === 0 && free >= 0) {
          if (near < 2.2) { pressure.push(free); free = -1; } else free += step;
        }
      } else owner = -1;
      if (tick % 15 === 0) { // read the pitch four times a second, steer in eight directions
        const dx = own || set ? s.dir[0] : b.x - p.x, dz = own || set ? (Math.abs(p.z) > 9 ? -p.z : 0) : b.z - p.z;
        const x = Math.abs(dx) > 0.55 ? Math.sign(dx) : 0, z = Math.abs(dz) > 0.55 ? Math.sign(dz) : 0;
        const len = Math.hypot(x, z) || 1;
        input.mx = x / len; input.mz = z / len; input.sprint = sprint;
        if (!button && tick >= next) {
          if (own || set) {
            if (Math.hypot(s.goalX(0) - p.x, p.z) < 22) { button = 'shoot'; left = [16, 24, 31, 38][choice++ % 4]; }
            else if (set || !p.idx || near < 2.4) { button = 'pass'; left = 7; }
          } else if (b.owner?.team && Math.hypot(dx, dz) < 4.5) { button = 'tackle'; left = 28; }
          if (button) next = tick + left + 25;
        }
      }
      for (const k of BTNS) {
        const q = input[k], down = button === k;
        q.pressed = down && !q.down; q.released = !down && q.down; q.down = down; q.t = down ? q.t + step : 0;
      }
      s.step(step, input);
      if (--left <= 0) button = '';
      if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0);
      if (s.phase === 'half') s.nextHalf();
      s.events.length = 0;
    }
    if (!s.so && s.phase !== 'full') throw Error('Unfinished game ' + i);
    total.gf += s.score[0]; total.ga += s.score[1];
    if (s.score[0] > s.score[1]) total.wins++; else if (s.score[0] === s.score[1]) total.draws++;
    total.shots += s.stats.shots[0]; total.against += s.stats.shots[1];
    total.passes += s.stats.pass[0]; total.complete += s.stats.passOk[0];
    total.taken += s.stats.poss[0]; total.time += s.stats.poss[0] + s.stats.poss[1];
  }
  const percentile = (a: number[], p: number) => round(a.sort((x, y) => x - y)[Math.floor(a.length * p)] ?? 0);
  console.log(JSON.stringify({ difficulty, sprint, games, wins: total.wins, draws: total.draws,
    goals: [total.gf, total.ga].map(v => round(v / games)), shots: [total.shots, total.against].map(v => round(v / games)),
    passing: round(total.complete / total.passes), possession: round(total.taken / total.time),
    carrySpeedP90: speed.map(v => percentile(v, 0.9)), secondsToPressureP50: percentile(pressure, 0.5) }));
}
