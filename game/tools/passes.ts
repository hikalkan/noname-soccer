// what happens to the player's passes when they are played under pressure
import { Sim } from '../src/game/sim.ts'; import { newInput } from '../src/game/types.ts';
const R: Record<string, number> = {}; for (let m = 0; m < 40; m++) { const s = new Sim({ half: 60, difficulty: 0.72, seed: 300 + m, human: true }), I = newInput(); s.setPhase('kickoff'); let t = 0, rel = false, pend = 0, tgt: any = null, d0 = 0;
  while (t < 60) { const p = s.ctrl, b = s.ball, own = b.owner === p || s.set?.taker === p; const foe = Math.min(...s.ps.filter((q) => q.team === 1).map((q) => Math.hypot(q.x - p.x, q.z - p.z)));
    const tx = own ? s.goalX(0) : b.x, tz = own ? p.z * 0.5 : b.z, l = Math.hypot(tx - p.x, tz - p.z) || 1; I.mx = Math.abs(tx - p.x) > 0.6 ? Math.sign(tx - p.x) : 0; I.mz = Math.abs(tz - p.z) > 0.8 ? Math.sign(tz - p.z) : 0; if (I.mx && I.mz) { I.mx *= 0.7; I.mz *= 0.7; } I.sprint = true; void l;
    const press = own && !rel && (foe < 1.8 || !!s.set) && Math.random() < 0.05; I.pass.pressed = press; I.pass.released = rel; I.pass.down = press; rel = press; s.step(1 / 60, I); t += 1 / 60;
    for (const e of s.events) if (e.e === 'kick' && e.p.team === 0 && (e.kind === 'pass' || e.kind === 'through')) { pend = 1; tgt = s.ball.target; d0 = tgt ? Math.hypot(tgt.x - s.ball.x, tgt.z - s.ball.z) : 0; } s.events.length = 0;
    if (pend && b.owner && s.sinceKick > 0.1) { const k = (tgt ? (d0 < 10 ? 'short' : d0 < 20 ? 'mid' : 'long') : 'NOTARGET') + (b.owner.team === 0 ? ' ok' : ' lost'); R[k] = (R[k] ?? 0) + 1; pend = 0; } if (s.phase !== 'play') pend = 0;
    if (s.phase === 'goal' && s.phaseT > 0.5) s.afterGoal(s.ball.x > 0 === s.dir[0] > 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); } }
console.log(R);
