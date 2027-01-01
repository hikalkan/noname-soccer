// node tools/air.ts [difficulty] [matches] [rival] - what becomes of every high ball and every shot (a scripted player against the computer)
import { Sim } from '../src/game/sim.ts'; import { STYLES } from '../src/game/styles.ts'; import { BTNS, newInput } from '../src/game/types.ts'; import { readFileSync } from 'node:fs';
const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'); (globalThis as any).window = globalThis; const D = +(process.argv[2] ?? 0.76), N = +(process.argv[3] ?? 6), n: Record<string, number> = {}, add = (k: string, v = 1) => (n[k] = (n[k] ?? 0) + v), src: Record<string, number> = {}, shots: Record<string, number> = {};
for (let m = 0; m < N; m++) {
  const s = new Sim({ half: 110, difficulty: D, seed: 300 + m, human: true, style: STYLES[+(process.argv[4] ?? 1)] }, [0.8, 0.82 + (D - 0.62) * 0.2]), I = newInput(); s.setPhase('kickoff'); let t = 0, up: { k: string; near: number[] } | null = null, last = ''; const G: any = ((globalThis as any).__game = { S: s, ctl: {} }); (0, eval)(BOT);
  while (s.phase !== 'full' && t < 700) {
    G.ctl.bot(I); s.step(1 / 60, I); for (const k of BTNS) { I[k].pressed = false; I[k].released = false; } t += 1 / 60; const b = s.ball;
    for (const e of s.events) {
      if (e.e === 'kick') { last = e.kind; const w = e.p.team ? 'cpu ' : 'ben '; if (up && (e.kind === 'header' || e.kind === 'volley' || e.kind === 'bicycle')) { add('son: ' + e.kind + (e.p.kick?.plain ? ' uzak' : ' kale')); add('rakip yakin ' + (up.near[1 - e.p.team] > 0 ? 'var' : 'yok')); up = null; } if (b.shot) { const d = b.shot.dist; shots[w + e.kind + (d < 11 ? ' <11' : d < 18 ? ' 11-18' : d < 26 ? ' 18-26' : ' 26+')] = (shots[w + e.kind + (d < 11 ? ' <11' : d < 18 ? ' 11-18' : d < 26 ? ' 18-26' : ' 26+')] ?? 0) + 1; } }
      if (e.e === 'land') add('blok/deyen'); if (e.e === 'post') add('direk'); if ((e.e as string) === 'block') add('siper'); if ((e.e as string) === 'clash') add('hava carpismasi'); if (e.e === 'goal') add('gol ' + e.how);
    }
    if (!up && !b.owner && b.y > 2.6 && b.vy < 0 && s.phase === 'play') { up = { k: last, near: [0, 0] }; src[last] = (src[last] ?? 0) + 1; }
    if (up && !b.owner && b.y < 2.4 && b.vy < 0 && !up.near[0] && !up.near[1]) for (const p of s.ps) if (!p.off && p.idx && Math.hypot(p.x - b.x, p.z - b.z) < 1.7) up.near[p.team]++;
    if (up && (b.owner || b.y < 0.2 || s.phase !== 'play')) { add('son: ' + (s.phase !== 'play' ? 'dışarı' : b.owner ? (b.owner.idx ? (b.y > 0.5 ? 'göğüs/diz' : 'ayak') : 'kaleci') : 'yere düştü')); up = null; }
    if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.ball.x > 0 === s.dir[0] > 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); s.events.length = 0;
  }
  for (const w of [0, 1] as const) { add(`şut ${w}`, s.stats.shots[w]); add(`isabet ${w}`, s.stats.on[w]); add(`korner ${w}`, s.stats.corners[w]); add(`gol ${w}`, s.score[w]); }
}
const f = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${(v / N).toFixed(1)}`).join('  '); console.log('SONUÇ  ' + f(n)); console.log('YÜKSEK TOP KAYNAĞI  ' + f(src)); console.log('ŞUTLAR  ' + f(shots));
