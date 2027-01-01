// node tools/cover.ts [CPU matches] - why does a goal go in, and could the keeper have done anything about it?
// 1. matches: every attempt at goal and every goal by what has really happened, headers and volleys, rebounds and own goals too. Of every one that goes in: was he on his feet, did he
//    stand in the right place, was he too far out or not far enough, did he have the time - or was it simply a good strike?
// 2. alone with the keeper, played with real buttons: what comes straight at him does not go through him, and whoever turns late does not find him a metre beside the right place
// Everything is measured from outside. The exit code is 1 when a limit is broken. finishing.ts only counts the shots struck with a foot from open play: about half of all attempts.
import { F } from '../src/game/field.ts';
import { reachTime } from '../src/game/keeper.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName, type Input, type KickKind, type Pl } from '../src/game/types.ts';

const MATCHES = +(process.argv[2] ?? 400), DT = 1 / 60, T0 = Date.now(), hyp = Math.hypot;
const LIMIT = {
  /** goals in a match, as in finishing.ts */ goals: [1.5, 4.5], /** share of the attempts that find him on the ground or in the air after something else */ down: 0.05, /** metres he stands beside the way that halves the goal when a ball out of the air is struck, on average */ beside: 0.6,
  /** share of the shots nearer to the middle of him than that, metres, that he stops */ body: 0.25, stops: 0.8, /** metres beside the right place when somebody has turned late */ turned: 0.45,
};
let bad = 0; const check = (name: string, ok: boolean, note = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); };
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), n2 = (x: number, w = 5) => x.toFixed(2).padStart(w), pc = (a: number, b: number) => `%${Math.round((100 * a) / (b || 1))}`.padStart(4);

/** a strike at goal and where the keeper is in that step */
interface Try {
  kind: KickKind; hot: boolean; set: boolean; dist: number; on: boolean; /** seconds until it is level with him, how far beside him, how high */ T: number; need: number; y: number;
  /** metres off his line, and beside the way that halves the goal */ out: number; beside: number; /** he has nothing else to do */ ready: boolean;
  /** seconds in hand from where he stands, from the same distance but in the middle, and from the best distance there is */ here: number; middle: number; best: number; end: 'gol' | 'kurtarış' | 'blok' | '';
}
function look(s: Sim, p: Pl, kind: KickKind, hot: boolean): Try {
  const b = s.ball, d = s.dir[p.team], gx = s.goalX(p.team), g = s.gk(1 - p.team), ax = Math.abs(gx - b.x), a = (Math.atan2(F.GW - b.z, ax) + Math.atan2(-F.GW - b.z, ax)) / 2, G = s.reach(gx), at = s.reach(g.x), out = Math.abs(gx - g.x);
  const hand = (z: number, r: ReturnType<Sim['reach']>) => (r ? r.t - g.react - reachTime(Math.abs(r.z - z), r.y) : -9), from = (o: number) => { const x = gx - d * o; return hand(b.z + (x - b.x) * d * Math.tan(a), s.reach(x)); }, middle = from(out);
  return { kind, hot, set: !!s.rules.direct || !!b.shot!.pen, dist: hyp(gx - b.x, b.z), on: !!G && Math.abs(G.z) < F.GW && G.y < F.GH, T: at?.t ?? 9, need: at ? Math.abs(at.z - g.z) : 9, y: at?.y ?? 9, out, beside: Math.abs((g.z - b.z) * Math.cos(a) - (g.x - b.x) * d * Math.sin(a)), ready: g.state === 'move', here: hand(g.z, at), middle, best: Math.max(middle, ...[1, 2, 3, 4, 5, 6, 7].map(from)), end: '' };
}
const WHY = ['ayakta değildi', 'yetişirdi', 'yeri yandan yanlıştı', 'çıkışı yanlıştı', 'erişilmezdi'] as const;
const why = (q: Try) => WHY[!q.ready ? 0 : q.here > 0 ? 1 : q.middle > 0 ? 2 : q.best > 0 ? 3 : 4];
const NAME: Partial<Record<KickKind, string>> = { shot: 'şut', header: 'kafa', volley: 'vole', bicycle: 'röveşata', chip: 'aşırtma' };

console.log(`1. Bilgisayar maçları (${MATCHES})`);
{
  const all: Try[] = [], cause = new Map<string, number>(); let goals = 0; for (let m = 0; m < MATCHES; m++) {
    const s = new Sim({ half: 110, difficulty: 0.76, seed: 50 + m, human: false }, [0.8, 0.8]), I = newInput(); let cur: Try | null = null, at = -9, via = ''; s.setPhase('kickoff');
    for (let i = 0; i < 40000 && s.phase !== 'full' && !s.so; i++) {
      s.step(DT, I); for (const e of s.events) {
        if (e.e === 'kick' && s.ball.shot?.by === e.p) { all.push((cur = look(s, e.p, e.kind, e.hot))); at = s.now; via = ''; }
        else if (e.e === 'save') { via = ', kaleciden döndü'; if (cur && !cur.end) cur.end = 'kurtarış'; } else if (e.e === 'block') { via = ', savunmadan sekti'; if (cur && !cur.end) cur.end = 'blok'; } else if (e.e === 'post') via = ', direkten döndü';
        else if (e.e === 'goal') { const own = cur && s.now - at < 4; if (own && cur!.end !== 'kurtarış') cur!.end = 'gol'; const k = e.own ? 'kendi kalesine' : e.pen ? 'penaltı' : own ? `${cur!.set ? 'duran toptan ' : ''}${NAME[cur!.kind] ?? cur!.kind}${cur!.hot ? ' (fırtına)' : ''}${via}` : 'şutsuz'; cause.set(k, (cause.get(k) ?? 0) + 1); }
      }
      s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.5) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    }
    goals += s.score[0] + s.score[1];
  }
  const told = [...cause.values()].reduce((x, y) => x + y, 0), open = all.filter((q) => q.on && !q.set && q.end !== 'blok'), air = open.filter((q) => q.kind !== 'shot' && q.ready);
  console.log(`  maç başına ${(all.length / MATCHES).toFixed(2)} deneme, ${(goals / MATCHES).toFixed(2)} gol\n  ${[...cause].sort((x, y) => y[1] - x[1]).map(([k, n]) => `${n} ${k}`).join(' | ')}`);
  console.log('\n  kaleyi bulan, oyundan       n   gol  kurtarış  uzaklık  süre  yanından  önde  açıdan'); for (const w of WHY) for (const [name, f] of [['ayakla', (q: Try) => q.kind === 'shot'], ['havadan', (q: Try) => q.kind !== 'shot']] as const) { const a = open.filter((q) => why(q) === w && f(q)); if (a.length) console.log(`  ${w.padEnd(20)} ${name.padEnd(7)}${String(a.length).padStart(4)}  ${pc(a.filter((q) => q.end === 'gol').length, a.length)}  ${pc(a.filter((q) => q.end === 'kurtarış').length, a.length)}      ${n2(mean(a.map((q) => q.dist)))}   ${n2(mean(a.map((q) => q.T)))}   ${n2(mean(a.map((q) => q.need)))}   ${n2(mean(a.map((q) => q.out)))}  ${n2(mean(a.map((q) => q.beside)))}`); }
  check('her golün bir nedeni var', told === goals, `${told}/${goals}`); check('goller ne kurur ne taşar', goals / MATCHES > LIMIT.goals[0] && goals / MATCHES < LIMIT.goals[1], (goals / MATCHES).toFixed(2));
  const down = all.filter((q) => !q.ready && !q.set).length / all.length; check('yetişemeyeceği topa çıkmaz: vuruşta ayaktadır', down < LIMIT.down, `denemelerin %${(100 * down).toFixed(1)}'inde değil`); check('ortayı okur: hava topuna vurulurken yerindedir', mean(air.map((q) => q.beside)) < LIMIT.beside, `açıdan ${n2(mean(air.map((q) => q.beside)))} m, ${air.length} vuruş`);
}

// ------------------------------------------------------------------ alone with him
/** düz: no side at all, the game picks the corner. ters: diagonally, and in the last moment the other way. Pressed for a clean strike at D metres from the goal line, L beside the middle */
type Arrow = 'düz' | 'ters' | 'çapraz';
const press = (I: Input, on: boolean) => { for (const k of BTNS as readonly BtnName[]) { const q = I[k], down = on && k === 'shoot'; q.pressed = down && !q.down; q.released = !down && q.down; q.down = down; q.t = down ? q.t + DT : 0; } };
function alone(level: number, D: number, L: number, arrow: Arrow, m: number, seed: number, end: 1 | -1): Try | null {
  const s = new Sim({ half: 6000, difficulty: level, seed, human: true, seats: [0] }, [0.8, 0.8]), p = s.ps[9], g = s.gk(1), I = newInput(); s.dir = [end, -end]; s.set = null; s.setPhase('play'); s.now = 1; for (const q of s.ps) { s.resetTo(q); q.off = q !== p && !!q.idx; q.x = s.dir[q.team] * -49; q.z = 0; } s.people.all[0].man = p;
  Object.assign(p, { x: end * (F.HX - 34), z: L, vx: end * 7.5, face: (end * Math.PI) / 2 }); Object.assign(g, { x: end * (F.HX - 4.2), z: L * 0.1, face: (-end * Math.PI) / 2 }); s.putBall(p.x + end * 0.5, L); s.ball.lastTeam = 0; s.gain(p); let t = 0, out: Try | null = null;
  for (let i = 0; i < 400; i++) {
    s.meter = [0, 0]; if (t || F.HX - end * p.x < D) t++; const side = !t || arrow === 'düz' ? 0 : arrow === 'ters' && t > 22 ? -m : m; I.mx = side ? end * Math.SQRT1_2 : end; I.mz = side * Math.SQRT1_2; I.sprint = true; press(I, t > 0 && t <= 28); s.step(DT, I);
    for (const e of s.events) { if (e.e === 'kick' && e.p === p && s.ball.shot && !out) out = look(s, p, e.kind, e.hot); else if (out && e.e === 'save') out.end = 'kurtarış'; else if (out && e.e === 'goal') out.end = 'gol'; } s.events.length = 0; if (out?.end || s.phase !== 'play') break;
  } return out;
}
console.log('\n2. Kaleciyle baş başa, temiz vuruş  (gol/kurtarış %; açıdan m; düğmeye 12 / 14 / 17 / 20 m kala basılır)');
{
  /** seeds for every distance, place and arrow. The first 16 are those it has always had, but on ORTA only about one attempt in 45 comes straight at him: 16 seeds bring 17 of those, too few to judge by */ const SEEDS = 96;
  const LEVELS = [['KOLAY', 0.45], ['ORTA', 0.76], ['ZOR', 0.95]] as const, lab = new Map<string, Try[]>(), /** attempts played on each level */ played = new Map<string, number>(), rate =(a: Try[], end: Try['end']) => a.filter((q) => q.end === end).length / (a.length || 1);
  for (const [name, level] of LEVELS) for (const arrow of ['düz', 'ters', 'çapraz'] as const) {
    const runs = [12, 14, 17, 20].map((D) => [-7, -2, 2, 7].flatMap((L) => Array.from({ length: SEEDS }, (_, i) => alone(level, D, L, arrow, i % 2 ? 1 : -1, 900 + i * 17, i % 4 < 2 ? 1 : -1)))), rows = runs.map((a) => a.filter((q) => !!q)); lab.set(name + arrow, rows.flat()); played.set(name, (played.get(name) ?? 0) + runs.flat().length);
    console.log(`  ${name.padEnd(6)}${arrow.padEnd(7)} ${rows.map((a) => `${Math.round(100 * rate(a, 'gol'))}/${Math.round(100 * rate(a, 'kurtarış'))}`.padEnd(8)).join('')} | ${rows.map((a) => n2(mean(a.map((q) => q.beside)))).join(' ')}`);
  }
  for (const name of ['ORTA', 'ZOR']) {
    const at = (['düz', 'ters', 'çapraz'] as const).flatMap((a) => lab.get(name + a)!).filter((q) => q.on && q.ready && q.need < LIMIT.body && q.y < 2 && q.T > 0.03), saved = at.filter((q) => q.end === 'kurtarış').length; check(`${name}: üstüne gelen top içinden geçmez`, at.length > 20 && rate(at, 'kurtarış') > LIMIT.stops, `${played.get(name)} denemede üstüne gelen ${at.length}, kurtarılan ${saved} (${pc(saved, at.length).trim()})`);
    const late = lab.get(name + 'ters')!; check(`${name}: son anda dönen onu açının yanında bulmaz`, mean(late.map((q) => q.beside)) < LIMIT.turned, `${n2(mean(late.map((q) => q.beside)))} m`);
  }
  const g = LEVELS.map(([n]) => mean((['düz', 'ters', 'çapraz'] as const).map((a) => rate(lab.get(n + a)!, 'gol')))); check('KOLAY kolay kalır, ZOR en zorudur', g[0] > 0.75 && g[0] > g[1] + 0.05 && g[1] > g[2], g.map((x) => pc(x, 1)).join(' '));
}
console.log(`\n${bad ? `${bad} HATA` : 'hepsi sınırların içinde'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
