// node tools/balance.ts [matches] - headless AI vs AI matches to check balance and rule flow
import { Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';
const N = +(process.argv[2] ?? 12), I = newInput(), T0 = Date.now();
const S = { goals: [0, 0], shots: [0, 0], on: [0, 0], saves: [0, 0], pass: [0, 0], ok: [0, 0], fouls: 0, cards: 0, pens: 0, corners: 0, throws: 0, gks: 0, fks: 0, so: 0, offs: 0, adv: 0, playon: 0, infr: 0, steals: 0, slides: 0, heads: 0, volleys: 0, bikes: 0, posts: 0, hot: 0, stuck: 0, nan: 0 }; const how: Record<string, number> = {}; const scores: string[] = [];
for (let m = 0; m < N; m++) {
  const s = new Sim({ half: 120, difficulty: 0.7, seed: 100 + m, human: false }, [0.8, 0.8]); s.setPhase('kickoff'); let t = 0, still = 0, lx = 0, lz = 0;
  while (s.phase !== 'full' && t < 900) {
    s.step(1 / 60, I); t += 1 / 60;
    if (s.phase === 'goal' && s.phaseT > 1) { s.afterGoal(s.ball.x > 0 === s.dir[0] > 0 ? 1 : 0); }
    if (s.phase === 'half' && s.phaseT > 1) s.nextHalf();
    if (Math.hypot(s.ball.x - lx, s.ball.z - lz) > 0.5) { lx = s.ball.x; lz = s.ball.z; still = 0; } else if ((still += 1 / 60) > 8) { S.stuck++; still = 0; if (S.stuck < 4) console.log('stuck', m, t.toFixed(1), s.phase, s.set?.kind, s.ball.owner?.id, s.ball.owner?.state, lx.toFixed(1), lz.toFixed(1)); }
    if (!Number.isFinite(s.ball.x + s.ps[3].x)) { S.nan++; break; }
    for (const e of s.events) { if (e.e === 'goal') how[e.own ? 'own' : e.how] = (how[e.own ? 'own' : e.how] ?? 0) + 1; if (e.e === 'foul') { S.fouls++; } if (e.e === 'card') S.cards++; if (e.e === 'offside') S.offs++; if (e.e === 'advantage') S.adv++; if (e.e === 'playon') S.playon++; if (e.e === 'infringe') { S.infr++; how['x:' + e.why] = (how['x:' + e.why] ?? 0) + 1; } if (e.e === 'set') { if (e.kind === 'penalty') S.pens++; if (e.kind === 'corner') S.corners++; if (e.kind === 'throwin') S.throws++; if (e.kind === 'goalkick') S.gks++; if (e.kind === 'freekick') S.fks++; } if (e.e === 'shootout') S.so++; if (e.e === 'steal') S.steals++; if (e.e === 'slide') S.slides++; if (e.e === 'post') S.posts++; if (e.e === 'kick') { if (e.kind === 'header') S.heads++; if (e.kind === 'volley') S.volleys++; if (e.kind === 'bicycle') S.bikes++; if (e.hot) S.hot++; } }
    s.events.length = 0;
  }
  for (const k of [0, 1]) { S.goals[k] += s.score[k]; S.shots[k] += s.stats.shots[k]; S.on[k] += s.stats.on[k]; S.saves[k] += s.stats.saves[k]; S.pass[k] += s.stats.pass[k]; S.ok[k] += s.stats.passOk[k]; } scores.push(s.score.join('-'));
}
const per = (o: any): any => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? v.map((x) => +(x / N).toFixed(1)) : +((v as number) / N).toFixed(2)]));
console.log(JSON.stringify(per(S))); console.log(how, scores.join(' '), (Date.now() - T0) + 'ms');
