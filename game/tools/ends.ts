import { Sim } from '../src/game/sim.ts'; import { newInput } from '../src/game/types.ts';
const I = newInput(), ends: Record<string, number> = {}; let entries = 0;
for (let m = 0; m < 10; m++) { const s = new Sim({ half: 120, difficulty: 0.7, seed: 50 + m, human: false }); s.setPhase('kickoff'); let t = 0, last: any = null, lx = 0, why = '', lk = '', lt = 0;
  while (s.phase !== 'full' && t < 400) { s.step(1 / 60, I); t += 1 / 60; if (s.phase === 'goal' && s.phaseT > 1) { s.afterGoal(s.ball.x > 0 === s.dir[0] > 0 ? 1 : 0); last = null; } if (s.phase === 'half') { s.nextHalf(); last = null; }
    for (const e of s.events) { if (e.e === 'kick') { why = e.kind + (e.kind === 'pass' || e.kind === 'through' ? (Math.hypot(s.ball.vx, s.ball.vz) > 17 ? '-long' : '-short') : ''); if (last && e.p.team === last.team) lk = why; } if (e.e === 'steal' || e.e === 'tackle') why = e.e; if (e.e === 'set') why = 'out:' + e.kind; } s.events.length = 0;
    const o = s.ball.owner; if (o && o !== last) { if (last && o.team !== last.team && lx > 0.2) { const k = (lx > 0.45 ? 'deep ' : 'mid ') + why; ends[k] = (ends[k] ?? 0) + 1; entries++; } last = o; } if (o) lx = o.x * s.dir[o.team] / 50; } }
console.log(entries, Object.entries(ends).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ':' + v).join('  '));
