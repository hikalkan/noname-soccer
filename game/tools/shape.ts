// node tools/shape.ts [difficulty] [matches] [rival] - how a team stands and moves: length, width, options, bunching, wings, breaks (a scripted player against the computer; team 1 = computer)
import { Sim } from '../src/game/sim.ts'; import { STYLES } from '../src/game/styles.ts'; import { BTNS, newInput } from '../src/game/types.ts'; import { readFileSync } from 'node:fs';
const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'); (globalThis as any).window = globalThis; const D = +(process.argv[2] ?? 0.76), N = +(process.argv[3] ?? 6);
const A: Record<string, [number, number, number]>[] = [{}, {}], add = (t: number, k: string, v: number) => { const o = (A[t][k] ??= [0, 0, 0]); o[0] += v; o[1]++; o[2] = Math.max(o[2], v); }, C: Record<string, number>[] = [{}, {}], cnt = (t: number, k: string, v = 1) => (C[t][k] = (C[t][k] ?? 0) + v);
for (let m = 0; m < N; m++) {
  const s: any = new Sim({ half: 110, difficulty: D, seed: 700 + m, human: true, style: STYLES[+(process.argv[4] ?? 1)] }, [0.8, 0.82 + (D - 0.62) * 0.2]), I = newInput(); s.setPhase('kickoff'); let t = 0, won = [-9, -9], ot = -1; const G: any = ((globalThis as any).__game = { S: s, ctl: {} }); (0, eval)(BOT);
  while (s.phase !== 'full' && t < 700) {
    G.ctl.bot(I); s.step(1 / 60, I); for (const k of BTNS) { I[k].pressed = false; I[k].released = false; } t += 1 / 60; const b = s.ball, o = b.owner;
    if (s.phase === 'play' && o && o.team !== ot) { ot = o.team; won[ot] = t; cnt(ot, 'top kazanma'); }
    for (const e of s.events) { if (e.e === 'kick') { const w = e.p.team; if (['through', 'cross', 'lob', 'chip', 'clear'].includes(e.kind)) cnt(w, e.kind); if (b.shot && b.shot.by === e.p && b.shot.t < 0.05) { cnt(w, 'şut'); if (t - won[w] < 8) cnt(w, 'şut: topu kazandıktan <8 sn'); } } if (e.e === 'offside') cnt(0, 'ofsayt düdüğü'); if (e.e === 'goal') cnt(e.team, 'gol'); }
    if (s.phase === 'play' && s.tick % 30 === 0 && o && o.idx) for (const w of [0, 1] as const) {
      const att = o.team === w, d = s.dir[w], M = s.ps.filter((p: any) => p.team === w && p.idx && !p.off), xs = M.map((p: any) => p.x * d).sort((a: number, c: number) => a - c), zs = M.map((p: any) => p.z).sort((a: number, c: number) => a - c), n = M.length, r = att ? 'hücum ' : 'savunma ', near = M.filter((p: any) => p !== o && Math.hypot(p.x - b.x, p.z - b.z) < 15).length;
      add(w, r + 'boy', xs[n - 1] - xs[0]); add(w, r + 'en', zs[n - 1] - zs[0]); add(w, r + '15 m içinde', near); let bunch = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (Math.hypot(M[i].x - M[j].x, M[i].z - M[j].z) < 3) bunch++; add(w, r + 'üst üste çift', bunch);
      if (att) {
        let op = 0, fwd = 0; for (const q of M) { if (q === o || s.rules.beyond(q)) continue; const D2 = Math.hypot(q.x - b.x, q.z - b.z); if (D2 < 4 || D2 > 28) continue; const k = 1 - 1.3 / D2; if (s.cut(b.x, b.z, b.x + (q.x - b.x) * k, b.z + (q.z - b.z) * k, s.ground(b.x, b.z, q.x, q.z).v, 1 - w) > 0.12) { op++; if ((q.x - b.x) * d > 2) fwd++; } } add(w, 'pas seçeneği', op); add(w, 'ileri pas seçeneği', fwd);
        add(w, 'ofsaytta duran', M.filter((q: any) => q !== o && q.x * d > s.rules.line(w) + 0.2 && q.x * d > 0).length); add(w, 'koşan (>5 m/s)', M.filter((q: any) => q !== o && Math.hypot(q.vx, q.vz) > 5).length); if (b.x * d > 17) { add(w, 'son üçtebirde kanatta', Math.abs(b.z) > 15 ? 1 : 0); add(w, 'ceza sahasında adam (son üçtebir)', M.filter((q: any) => q !== o && q.x * d > 33 && Math.abs(q.z) < 19.5).length); }
      } else { const own = -d * 50, L = Math.hypot(own - b.x, b.z); add(w, 'baskı mesafesi', Math.min(...M.map((p: any) => Math.hypot(p.x - b.x, p.z - b.z)))); if (L < 30) add(w, 'top ile kale arası adam', M.filter((p: any) => Math.hypot(own - p.x, p.z) < L - 0.5 && Math.abs(p.z - b.z * Math.abs((own - p.x) / (own - b.x || 1))) < 5).length); }
    }
    if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.ball.x > 0 === s.dir[0] > 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); s.events.length = 0;
  }
}
const keys = [...new Set([...Object.keys(A[0]), ...Object.keys(A[1])])].sort(); console.log('ortalama'.padEnd(38), 'ben'.padStart(7), 'cpu'.padStart(7)); for (const k of keys) console.log(k.padEnd(38), ...[0, 1].map((w) => (A[w][k] ? (A[w][k][0] / A[w][k][1]).toFixed(2) : '-').padStart(7)));
console.log('maç başına', [0, 1].map((w) => (w ? 'CPU ' : 'BEN ') + Object.entries(C[w]).map(([k, v]) => k + ' ' + (v / N).toFixed(1)).join('  ')).join('\n           '));
