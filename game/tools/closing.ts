// node tools/closing.ts - one on one with the keeper: does he close the angle, is he on his feet when it is struck, and is there more than one way past him?
// A man runs through alone, played with real buttons, at both goals and by both teams. `table` as argument prints the whole table and nothing else.
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import type { Side } from '../src/game/people.ts';
import { BTNS, newInput, type BtnName, type Input } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, T0 = Date.now(), LEVELS = [['KOLAY', 0.45], ['ORTA', 0.76], ['ZOR', 0.95]] as const;
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), pc = (x: number) => `%${Math.round(100 * x)}`, n2 = (x: number) => x.toFixed(2);
let bad = 0; const check = (name: string, ok: boolean, note = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name.padEnd(72)} ${note}`); };
const hold = (I: Input, key: BtnName | '') => { for (const k of BTNS) { const q = I[k], down = key === k; q.pressed = down && !q.down; q.released = !down && q.down; q.down = down; q.t = down ? q.t + DT : 0; } };

/** çapraz: diagonally all the way. köşe: straight on, only at the end the corner. düz: no side at all. ters: diagonally, and in the last moment the other way */
type Arrow = 'çapraz' | 'köşe' | 'düz' | 'ters';
/** presses `key` at D metres from the goal line for `hold` frames, coming from L metres beside the middle. chase: a defender is on his goal side. square: he does not shoot, he rolls it across to a man beside him */
interface Run { D: number; L: number; arrow: Arrow; key: BtnName; hold: number; chase?: boolean; square?: boolean }
interface Shot { end: 'gol' | 'tuttu' | 'çeldi' | 'direk' | 'dışarı' | 'ayağında' | ''; struck: boolean; dist: number; out: number; fwd: number; off: number; feet: number; step: number; reach: number; kind: string; after: string; ball: number }

function world(level: number, seed: number, team: Side, end: 1 | -1, keep: (i: number) => boolean) {
  const s = new Sim({ half: 6000, difficulty: level, seed, human: true, seats: [team] }, [0.8, 0.8]), foe = (1 - team) as Side, p = s.ps[team * 11 + 9], g = s.gk(foe);
  s.dir = team ? [-end, end] : [end, -end]; s.set = null; s.setPhase('play'); s.now = 1; for (const q of s.ps) { s.resetTo(q); q.off = q !== p && !!q.idx && !keep(q.team * 11 + q.idx); q.x = s.dir[q.team] * -49; q.z = 0; } s.people.all[0].man = p; return { s, p, g, foe };
}
function play(level: number, r: Run, m: 1 | -1, seed: number, team: Side, end: 1 | -1): Shot {
  const cover = (1 - team) * 11 + 3, mate = team * 11 + 10, { s, p, g } = world(level, seed, team, end, (i) => (!!r.chase && i === cover) || (!!r.square && i === mate)), I = newInput(), b = s.ball, c = s.ps[cover], w = s.ps[mate], x0 = 34;
  Object.assign(p, { x: end * (F.HX - x0), z: r.L, vx: end * 7.5, face: (end * Math.PI) / 2 }); Object.assign(g, { x: end * (F.HX - 4.2), z: r.L * 0.1, face: (-end * Math.PI) / 2 }); if (r.chase) Object.assign(c, { x: end * (F.HX - x0 + 5), z: r.L + 1, vx: end * 7 });  s.putBall(p.x + end * 0.5, r.L); b.lastTeam = team; s.gain(p);
  const out: Shot = { end: '', struck: false, dist: 0, out: 0, fwd: 0, off: 0, feet: 0, step: 0, reach: 0, kind: '', after: '', ball: 0 }; let t = 0, u = 0, rest = 150, gx0 = g.x, gz0 = g.z, bx = b.x, by = b.y, bz = b.z;
  for (let i = 0; i < 600 && rest > 0; i++) {
    s.meter = [0, 0]; const dg = Math.abs(end * F.HX - p.x), on = t > 0 || dg < r.D; if (on) t++; const side = r.arrow === 'düz' || !on || (r.arrow === 'köşe' && t < r.hold - 6) ? 0 : m; let key: BtnName | '' = on && t <= r.hold ? r.key : '';
    [I.mx, I.mz] = r.arrow === 'köşe' && side ? [0, m] : side ? [end * Math.SQRT1_2, m * Math.SQRT1_2] : [end, 0]; if (r.arrow === 'ters' && on) I.mz = t < r.hold - 5 ? m * Math.SQRT1_2 : -m * Math.SQRT1_2;
    if (r.square) { if (t === 1) Object.assign(w, { x: p.x - end * 0.5, z: p.z - Math.sign(r.L) * 8, vx: end * 7, vz: 0, face: (end * Math.PI) / 2 }); /* somebody has come along beside him */ key = on && t <= 8 ? 'pass' : ''; if (on) [I.mx, I.mz] = [0, -Math.sign(r.L)]; if (b.owner === w) u++; if (u) { [I.mx, I.mz] = [end, 0]; key = u <= 20 ? 'shoot' : ''; } }
    I.sprint = true; hold(I, key); s.step(DT, I);
    if (g.state === 'move' && !out.struck) out.feet = Math.max(out.feet, hyp(g.vx, g.vz)); if (s.phase === 'play') out.step = Math.max(out.step, hyp(g.x - gx0, g.z - gz0)); gx0 = g.x; gz0 = g.z; if (s.phase === 'play' && b.owner !== g) out.ball = Math.max(out.ball, hyp(b.x - bx, b.y - by, b.z - bz)); bx = b.x; by = b.y; bz = b.z;
    for (const e of s.events) {
      if (e.e === 'kick' && e.p.team === team && b.shot && !out.struck) { const L = hyp(end * F.HX - b.x, b.z), ux = (end * F.HX - b.x) / L, uz = -b.z / L; Object.assign(out, { struck: true, dist: b.shot.dist, out: F.HX - end * g.x, fwd: -end * g.vx, off: Math.abs((g.x - b.x) * uz - (g.z - b.z) * ux) }); }
      if (e.e === 'goal' && !out.end) out.end = 'gol'; if (e.e === 'save' && !out.end) { out.end = out.struck ? (e.caught ? 'tuttu' : 'çeldi') : 'ayağında'; out.kind = e.kind; if (e.kind !== 'smother' && g.save) out.reach = hyp(g.save.x - g.x, g.save.z - g.z); } if (e.e === 'post' && !out.end) out.end = 'direk'; if (e.e === 'miss' && !out.end) out.end = 'dışarı';
    }
    s.events.length = 0; if (out.end) { rest = out.end === 'çeldi' ? rest - 1 : 0; if (s.phase !== 'play') { out.after = String(s.set?.kind ?? s.phase); rest = 0; } }
  } return out;
}
const often = (level: number, r: Omit<Run, 'L'>, n = 12) => { const a: Shot[] = []; for (const L of [-7, -2, 2, 7]) for (let i = 0; i < n; i++) a.push(play(level, { ...r, L }, i % 2 ? 1 : -1, 500 + i * 13, ((i >> 2) % 2) as Side, i % 4 < 2 ? 1 : -1)); return a; };
const of = (a: Shot[], ...e: string[]) => a.filter((q) => e.includes(q.end)).length / a.length, goals = (a: Shot[]) => of(a, 'gol'), saves = (a: Shot[]) => of(a, 'tuttu', 'çeldi', 'ayağında');

const DS = [10, 14, 18, 22], KEYS = { tam: ['shoot', 28], normal: ['shoot', 20], plase: ['shoot', 12], aşırtma: ['lob', 14] } as const, ROWS: [keyof typeof KEYS, Arrow][] = [['tam', 'çapraz'], ['tam', 'köşe'], ['tam', 'düz'], ['tam', 'ters'], ['normal', 'çapraz'], ['normal', 'düz'], ['normal', 'ters'], ['plase', 'çapraz'], ['plase', 'düz'], ['aşırtma', 'çapraz'], ['aşırtma', 'düz']];
/** goals of a hundred on KOLAY with the keeper as he was before closing.ts, same runs */
const BEFORE: Record<string, number[]> = { 'tam çapraz': [71, 100, 96, 73], 'tam düz': [63, 65, 100, 92], 'normal çapraz': [65, 85, 60, 6], 'normal düz': [63, 69, 81, 27], 'plase çapraz': [72, 94, 29, 0], 'aşırtma çapraz': [52, 17, 4, 0] };
const all: Record<string, Shot[]> = {}; console.log(`gol/kurtarış %, düğmeye basılan uzaklık ${DS.join(' / ')} m`);
for (const [name, level] of LEVELS) { console.log(name); for (const [what, arrow] of ROWS) { const [key, h] = KEYS[what], row = DS.map((D) => (all[`${name} ${what} ${arrow} ${D}`] = often(level, { D, arrow, key, hold: h }))); console.log(`  ${what.padEnd(8)}${arrow.padEnd(7)}`, row.map((a) => `${Math.round(100 * goals(a))}/${Math.round(100 * saves(a))}`.padEnd(7)).join(' '), '| önde', row.map((a) => mean(a.filter((q) => q.struck).map((q) => q.out)).toFixed(1)).join(' '), '| açı', row.map((a) => n2(mean(a.filter((q) => q.struck).map((q) => q.off)))).join(' ')); } }
const at = (name: string, what: string, arrow: string, ...D: number[]) => (D.length ? D : DS).flatMap((d) => all[`${name} ${what} ${arrow} ${d}`]);
for (const [name, level] of LEVELS) { const sq = often(level, { D: 13, arrow: 'düz', key: 'pass', hold: 8, square: true }), ch = often(level, { D: 16, arrow: 'düz', key: 'shoot', hold: 20, chase: true }); all[`${name} yan`] = sq; all[`${name} savunmacı`] = ch; console.log(`${name.padEnd(6)} yan pas: vuruş ${pc(sq.filter((q) => q.struck).length / sq.length)} gol ${pc(goals(sq))} | önünde savunmacı: vuruş ${pc(ch.filter((q) => q.struck).length / ch.length)} gol ${pc(goals(ch))} önde ${mean(ch.filter((q) => q.struck).map((q) => q.out)).toFixed(1)}`); }
if (process.argv.includes('table')) process.exit(0);

console.log('\nadalet');
const old = Object.entries(BEFORE).map(([k, v]) => [k, mean(v) / 100, goals(at('KOLAY', ...(k.split(' ') as [string, string])))] as const), was = mean(old.map((q) => q[1])), is = mean(old.map((q) => q[2]));
check('KOLAY zorlaşmadı', is > was - 0.02 && old.every(([, a, b]) => b > a - 0.08), `gol ${pc(was)} -> ${pc(is)}, ${old.map(([k, a, b]) => `${k} ${pc(a)}>${pc(b)}`).join(', ')}`);
for (const n of ['ORTA', 'ZOR']) {
  const sure = ROWS.map(([w, a]) => [`${w} ${a}`, goals(at(n, w, a))] as const).sort((a, b) => b[1] - a[1])[0]; check(`${n}: hiçbir vuruş her yerden garanti değil`, sure[1] < 0.88, `en iyisi ${sure[0]} ${pc(sure[1])}`);
  const flat = [...at(n, 'tam', 'düz', 10, 14), ...at(n, 'normal', 'düz', 10, 14)]; check(`${n}: açıyı kapatan kaleciye düz vurmak kötü tercih`, goals(flat) < 0.5 && saves(flat) > 0.4, `gol ${pc(goals(flat))} kurtarış ${pc(saves(flat))}`);
  const best = DS.map((D) => ROWS.map(([w, a]) => [`${w} ${a}`, goals(at(n, w, a, D))] as const).sort((a, b) => b[1] - a[1])[0]); check(`${n}: iyi seçenek her uzaklıkta var, ama hep aynısı değil`, best.every((q) => q[1] > 0.4) && new Set(best.map((q) => q[0])).size > 1, best.map(([k, v], i) => `${DS[i]} m ${k} ${pc(v)}`).join(', '));
  const lift = goals(at(n, 'aşırtma', 'düz', 14)), low = goals(at(n, 'tam', 'düz', 14)); check(`${n}: kaleci çok çıkınca aşırtma düz vuruştan iyi`, lift > low + 0.05, `${pc(lift)} / ${pc(low)}`);
  const late = goals(at(n, 'tam', 'ters', 18, 22)), told = goals(at(n, 'tam', 'çapraz', 18, 22)); check(`${n}: son anda dönen onu ters ayakta yakalar`, late > told + 0.15, `${pc(late)} / ${pc(told)}`);
  const sq = all[`${n} yan`].filter((q) => q.struck); check(`${n}: yan pas işe yarar`, sq.length > 30 && goals(sq) > goals(flat) + 0.1, `gol ${pc(goals(sq))}, ${sq.length} vuruş`);
}
for (const [n] of LEVELS) { const f = goals(at(n, 'tam', 'çapraz')), o = goals(at(n, 'normal', 'çapraz')), far = goals([...at(n, 'aşırtma', 'düz', 22), ...at(n, 'aşırtma', 'çapraz', 22)]); check(`${n}: tam vuruş değerli, uzaktan aşırtma değil`, f > o + 0.1 && far < 0.15, `tam ${pc(f)} normal ${pc(o)}, uzaktan aşırtma ${pc(far)}`); }
{ const k = LEVELS.map(([n]) => saves(ROWS.flatMap(([w, a]) => at(n, w, a)))); check('iyi kaleci daha çok kurtarır: KOLAY < ORTA < ZOR', k[0] < k[1] && k[1] < k[2], k.map(pc).join(' ')); }
{ const every = LEVELS.flatMap(([n]) => ROWS.flatMap(([w, a]) => DS.map((D) => all[`${n} ${w} ${a} ${D}`]))), side = (f: (i: number) => boolean) => goals(every.flatMap((a) => a.filter((_, i) => f(i % 12)))), l = side((i) => i % 4 < 2), r = side((i) => i % 4 > 1), t0 = side((i) => !((i >> 2) % 2)), t1 = side((i) => !!((i >> 2) % 2)); check('iki kalede ve iki takımda aynı', Math.abs(l - r) < 0.06 && Math.abs(t0 - t1) < 0.06, `kale ${pc(l)} ${pc(r)}, takım ${pc(t0)} ${pc(t1)}`); }

console.log('\nduruş');
for (const [n] of LEVELS) { const a = ROWS.flatMap(([w, b]) => at(n, w, b, 14, 18, 22)).filter((q) => q.struck), alone = at(n, 'normal', 'düz', 14, 18).filter((q) => q.struck), ch = all[`${n} savunmacı`].filter((q) => q.struck); check(`${n}: ayakta karşılar, açıyı tutar`, Math.abs(mean(a.map((q) => q.fwd))) < 0.8 && mean(a.map((q) => q.off)) < 0.4, `ileri ${n2(mean(a.map((q) => q.fwd)))} m/s, açıdan ${n2(mean(a.map((q) => q.off)))} m`); check(`${n}: önünde savunmacı varken o kadar çıkmaz`, mean(ch.map((q) => q.out)) < mean(alone.map((q) => q.out)) - 0.5, `${n2(mean(ch.map((q) => q.out)))} / ${n2(mean(alone.map((q) => q.out)))} m`); }
for (const [what, keys, most] of [['hangi düğme basılı bilmez', ['shoot', 'lob'], 1e-6], ['düğme basılıyken de adamla gider', ['shoot', ''], 0.5]] as [string, (BtnName | '')[], number][]) { // The same run with one button down, with another one, and with none. With none the ball lies a little differently at the man's feet, and that he may see
  let n = 0, gap = 0; for (const [, level] of LEVELS) for (const z of [-6, 1, 5]) for (const end of [1, -1] as const) { const two = keys.map((key) => { const { s, p, g } = world(level, 77, 0, end, () => false), I = newInput(); Object.assign(p, { x: end * 28, z, vx: end * 7.5, face: (end * Math.PI) / 2 }); Object.assign(g, { x: end * 45.8, z: z * 0.1, face: (-end * Math.PI) / 2 }); s.putBall(end * 28.5, z); s.ball.lastTeam = 0; s.gain(p); return Array.from({ length: 70 }, () => { I.mx = end; I.mz = 0; I.sprint = true; hold(I, key); s.step(DT, I); return [p.x, p.z, g.x, g.z, p.state === 'kick' ? 1 : 0]; }); }); for (let i = 0; i < 70; i++) { const [a, b] = [two[0][i], two[1][i]]; if (a[4] || b[4] || hyp(a[0] - b[0], a[1] - b[1]) > 1e-6) break; n++; gap = Math.max(gap, hyp(a[2] - b[2], a[3] - b[3])); } }
  check(what, n > 300 && gap < most, `${n} adımda en çok ${n2(gap)} m fark`);
}
{ // the ball has gone past him to the side
  const a: number[] = [], v: number[] = []; for (const [, level] of LEVELS) for (const end of [1, -1] as const) for (const m of [1, -1] as const) { const { s, p, g } = world(level, 41, 0, end, () => false), I = newInput(); Object.assign(p, { x: end * 42.5, z: m * 5, vx: end * 5, vz: m * 3, face: (end * Math.PI) / 2 }); Object.assign(g, { x: end * 40.5, z: m * 1.5, face: (-end * Math.PI) / 2 }); s.putBall(end * 43, m * 5.4); s.ball.lastTeam = 0; s.gain(p); const at0 = Math.abs(g.x); let top = 0; for (let i = 0; i < 45; i++) { I.mx = end * 0.4; I.mz = m * 0.9; I.sprint = true; hold(I, ''); s.step(DT, I); top = Math.max(top, hyp(g.vx, g.vz)); } a.push(Math.abs(g.x) - at0); v.push(top); }
  check('geçilince donmaz, kaleye koşar', Math.min(...a) > 1.5 && Math.min(...v) > 3.5, `0,75 sn'de en az ${n2(Math.min(...a))} m, ${n2(Math.min(...v))} m/s`);
}

console.log('\nfizik');
{ const a = Object.values(all).flat(), sv = a.filter((q) => q.end === 'çeldi'), top = (f: (q: Shot) => number) => Math.max(...a.map(f)), to = (e: string) => sv.filter((q) => q.after === e).length;
  check('ışınlanma yok, koşusu insan işi', top((q) => q.step) < 9.6 / 60 && top((q) => q.feet) < 8.5, `adımda ${n2(top((q) => q.step))} m, ${n2(top((q) => q.feet))} m/s`); check('kolu bacağı uzamaz', top((q) => q.reach) < 1.51, `en uzak ${n2(top((q) => q.reach))} m`); check('top sıçramaz', top((q) => q.ball) < 45 / 60, `adımda ${n2(top((q) => q.ball))} m`);
  check('çelinen top korner de olur, oyunda da kalır', to('corner') > sv.length * 0.1 && to('corner') < sv.length * 0.9, `${sv.length} çelmede ${to('corner')} korner, ${sv.filter((q) => !q.after).length} oyunda, ${to('goal')} gol`);
  const again = () => JSON.stringify([1, -1].map((end) => play(0.95, { D: 14, L: 2, arrow: 'ters', key: 'shoot', hold: 28 }, 1, 9, 1, end as 1 | -1))); check('aynı tohum aynı sonuç', again() === again()); }
console.log(`\n${bad ? `${bad} HATA` : 'hepsi sınırların içinde'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
