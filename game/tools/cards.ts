// node tools/cards.ts [difficulty] [matches] [rival] - every foul with a card: how it came about
import { Sim } from '../src/game/sim.ts'; import { Rules } from '../src/game/rules.ts'; import { STYLES } from '../src/game/styles.ts'; import { BTNS, newInput } from '../src/game/types.ts'; import { readFileSync } from 'node:fs';
const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'); (globalThis as any).window = globalThis; const D = +(process.argv[2] ?? 0.62), N = +(process.argv[3] ?? 6); const n: any = {}, log: string[] = [];
let cur = ''; const P = Rules.prototype as any, c0 = P.contact, b0 = P.book, add = (k: string) => (n[k] = (n[k] ?? 0) + 1);
P.book = function (p: any, c: number) { b0.call(this, p, c); const q = this.cards.at(-1); log.push(`${p.team ? 'CPU' : 'BEN'} ${q.c === 2 ? 'KIRMIZI' : 'sarı'}${q.second ? ' (2.)' : ''} ${cur}`); };
P.contact = function (by: any, on: any, c: any) { const S = this.S as Sim, f = S.stats.fouls[by.team], cov = this.cover(on), dg = Math.hypot(S.goalX(on.team) - on.x, on.z); cur = `${c.slide ? 'kayma' : 'ayakta'} v${c.speed.toFixed(1)} ${c.ball ? 'top' : 'adam'} ${c.behind ? 'arkadan' : ''} cov${cov} dg${dg.toFixed(0)} z${on.z.toFixed(0)}`; c0.call(this, by, on, c); add(by.team + (c.slide ? ' slide' : ' stand') + (c.ball ? ' ball' : ' man') + (c.behind ? ' behind' : '')); if (S.stats.fouls[by.team] > f) add(by.team + ' FAUL'); };
for (let m = 0; m < N; m++) {
  const s = new Sim({ half: 110, difficulty: D, seed: 900 + m, human: true, style: STYLES[+(process.argv[4] ?? 0)] }, [0.8, 0.82 + (D - 0.62) * 0.2]), I = newInput(); s.setPhase('kickoff'); let t = 0; const G: any = ((globalThis as any).__game = { S: s, ctl: {} }); (0, eval)(BOT);
  while (s.phase !== 'full' && t < 700) { G.ctl.bot(I); s.step(1 / 60, I); for (const k of BTNS) { I[k].pressed = false; I[k].released = false; } t += 1 / 60; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.ball.x > 0 === s.dir[0] > 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); s.events.length = 0; }
}
for (const k in n) n[k] = +(n[k] / N).toFixed(2); console.log(JSON.stringify(n)); console.log(log.join('\n'));
