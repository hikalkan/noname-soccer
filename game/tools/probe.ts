import { Sim } from '../src/game/sim.ts'; import { newInput } from '../src/game/types.ts';
const I = newInput(), zone = new Array(10).fill(0); let hold = 0, holds = 0, cur: any = null, ct = 0; const lost: Record<string, number> = {}; let gainBy = { same: 0, foe: 0 }; let lastOwnerTeam = -1; let zdeep = 0, n = 0;
for (let m = 0; m < 6; m++) { const s = new Sim({ half: 120, difficulty: 0.7, seed: 7 + m, human: false }); s.setPhase('kickoff'); let t = 0;
  while (s.phase !== 'full' && t < 500) { s.step(1 / 60, I); t += 1 / 60; if (s.phase === 'goal' && s.phaseT > 1) s.afterGoal(s.ball.x > 0 === s.dir[0] > 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    const o = s.ball.owner; if (o) { const u = o.x * s.dir[o.team] / 50; zone[Math.min(9, Math.max(0, Math.floor((u + 1) * 5)))]++; n++; if (o !== cur) { if (o.team === lastOwnerTeam) gainBy.same++; else gainBy.foe++; lastOwnerTeam = o.team; if (cur) { hold += ct; holds++; } cur = o; ct = 0; } ct += 1 / 60; }
    for (const e of s.events) { const k = e.e === 'kick' ? 'k_' + e.kind : e.e; lost[k] = (lost[k] ?? 0) + 1; } s.events.length = 0; } }
console.log('zone% own→opp', zone.map((z) => Math.round(z / n * 100)).join(' '), 'hold s', (hold / holds).toFixed(2), gainBy, lost);
