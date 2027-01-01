// node tools/human.ts [difficulty] [matches] [rival 1-4] - the scripted player of tools/bot.js against the computer
import { Sim } from '../src/game/sim.ts'; import { STYLES } from '../src/game/styles.ts'; import { BTNS, newInput } from '../src/game/types.ts'; import { readFileSync } from 'node:fs';
const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'); (globalThis as any).window = globalThis;
const D = +(process.argv[2] ?? 0.62), N = +(process.argv[3] ?? 10); const T: any = { gf: 0, ga: 0, sf: 0, sa: 0, onf: 0, ona: 0, sv: 0, svA: 0, W: 0, D: 0, L: 0, poss: 0, steals: 0, stealsA: 0, hot: 0, fouls: 0, foulsA: 0, pens: 0, cor: 0 }; const how: any = {}, scores: string[] = [];
for (let m = 0; m < N; m++) {
  const s = new Sim({ half: 110, difficulty: D, seed: 900 + m, human: true, style: STYLES[+(process.argv[4] ?? 0)] }, [0.8, 0.82 + (D - 0.62) * 0.2]), I = newInput(); s.setPhase('kickoff'); let t = 0; const G: any = ((globalThis as any).__game = { S: s, ctl: {} }); (0, eval)(BOT);
  while (s.phase !== 'full' && t < 700) {
    G.ctl.bot(I);
    s.step(1 / 60, I); for (const k of BTNS) { I[k].pressed = false; I[k].released = false; } t += 1 / 60;
    if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.ball.x > 0 === s.dir[0] > 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    for (const e of s.events) { if (e.e === 'goal') { const k = (e.team ? 'cpu ' : 'me ') + (e.own ? 'own' : e.how); how[k] = (how[k] ?? 0) + 1; } if (e.e === 'steal') e.p.team ? T.stealsA++ : T.steals++; if (e.e === 'beat') { const k = e.p.team ? 'beatA' : 'beat'; T[k] = (T[k] ?? 0) + 1; } if (e.e === 'ready') { const k = e.team ? 'readyA' : 'ready'; T[k] = (T[k] ?? 0) + 1; } if (e.e === 'card') { const k = (e.p.team ? 'A' : '') + (e.card === 2 ? 'red' : 'yel'); T[k] = (T[k] ?? 0) + 1; } if (['slide', 'tackle', 'leap', 'offside', 'advantage', 'playon', 'infringe', 'nogoal', 'shootout'].includes(e.e)) T[e.e] = (T[e.e] ?? 0) + 1; if (e.e === 'post') T.post = (T.post ?? 0) + 1; if (e.e === 'miss') T.miss = (T.miss ?? 0) + 1; if (e.e === 'foul') e.by.team ? T.foulsA++ : T.fouls++; if (e.e === 'kick' && e.hot) T.hot++; if (e.e === 'set') { if (e.kind === 'penalty') T.pens++; if (e.kind === 'corner') T.cor++; } } s.events.length = 0;
  }
  T.pass = (T.pass ?? 0) + s.stats.pass[0]; T.pok = (T.pok ?? 0) + s.stats.passOk[0]; T.gf += s.score[0]; T.ga += s.score[1]; T.sf += s.stats.shots[0]; T.sa += s.stats.shots[1]; T.onf += s.stats.on[0]; T.ona += s.stats.on[1]; T.sv += s.stats.saves[0]; T.svA += s.stats.saves[1]; T.poss += s.stats.poss[0] / (s.stats.poss[0] + s.stats.poss[1]); s.score[0] > s.score[1] ? T.W++ : s.score[0] < s.score[1] ? T.L++ : T.D++; scores.push(s.score.join('-'));
}
for (const k in T) if (!'WDL'.includes(k)) T[k] = +(T[k] / N).toFixed(2); console.log('diff', D, JSON.stringify(T), JSON.stringify(how), scores.join(' '));
