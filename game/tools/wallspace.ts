// node tools/wallspace.ts - serbest vuruşta herkesin yeri: dokuz diziliş çifti, iki takım, iki kale, sahanın her yeri, direkt ve endirekt. 9,15 m, kimse kimsenin üstünde değil, baraj sıkı ve sahada, kaleci önünü görür, top oynanana dek kimse kaymaz
import { F } from '../src/game/field.ts';
import { LAW } from '../src/game/rules.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Pl, type Why } from '../src/game/types.ts';

const DT = 1 / 60, T0 = Date.now(), FORMS = ['4-4-2', '4-3-3', '3-5-2'] as const, NONE = newInput(), hyp = Math.hypot;
/** team-mates are pushed apart below this, see Sim.collide; two men of the wall stand this close; so far beside the ways to both posts nobody stands */
const ROOM = 0.95, SHOULDER = 0.6, FREE = 2.4;
type Form = (typeof FORMS)[number];
interface Spot { forms: [Form, Form]; team: 0 | 1; /** he plays towards the other goal */ flip: boolean; /** along the attack, and to the right of it */ u: number; w: number; why: Why; /** men sent off on the side that defends */ out?: number; human?: boolean }

let bad = 0; const check = (name: string, L: string[], info: string) => { if (L.length) bad++; console.log(`  ${L.length ? '✗ HATA' : '✓'} ${name}  (${L.length ? `${L.length}: ${L.slice(0, 5).join(' | ')}` : info})`); };
const name = (p: Pl) => `${p.team}:${p.idx}`, say = (s: Spot) => `${s.forms.join('/')} ${s.team}${s.flip ? ' ters' : ''} ${s.u},${s.w}${s.why === 'foul' ? '' : ' endirekt'}${s.out ? ` ${11 - s.out} kişi` : ''}`;

/** the whistle, and everybody has found his place */
function place(s: Spot): Sim {
  const S = new Sim({ half: 600, difficulty: 0.76, seed: 5, human: !!s.human, formations: s.forms }, [0.8, 0.8]); if (s.flip) S.dir = [-1, 1]; S.phase = 'play'; S.phaseT = 5; S.time = 100;
  for (let i = 0; i < (s.out ?? 0); i++) S.ps[(1 - s.team) * 11 + 10 - i * 3].off = true; const d = S.dir[s.team]; S.dead('freekick', s.team, s.u * d, s.w * d, s.why); for (let i = 0; i < 200 && S.phase !== 'setpiece'; i++) S.step(DT, NONE); return S;
}
const wrong = { away: [] as string[], close: [] as string[], own: [] as string[], line: [] as string[], pitch: [] as string[], view: [] as string[], off: [] as string[], keeper: [] as string[], run: [] as string[], ref: [] as string[] }; let nearest = 9, least = 99, walls = 0;
function look(at: Spot, S: Sim) {
  const s = S.set!, d = S.dir[s.team], gx = S.goalX(s.team), P = S.ps.filter((p) => !p.off), men = s.wall?.men ?? [], g = S.gk(1 - s.team), note = (L: string[], what: string) => L.push(`${say(at)}: ${what}`); if (men.length) walls++;
  for (const p of P) {
    const D = hyp(p.x - s.x, p.z - s.z), onLine = (gx - p.x) * d < 0.6 && Math.abs(p.z) < F.GW; if (p.team !== s.team && !onLine) { least = Math.min(least, D); if (D < LAW.AWAY) note(wrong.away, `${name(p)} ${D.toFixed(2)} m`); }
    if (Math.abs(p.x) > F.HX || Math.abs(p.z) > F.HZ) { if (p !== s.taker) note(wrong.pitch, `${name(p)} ${(p.x * d).toFixed(1)},${(p.z * d).toFixed(1)}`); }
    if (p.team === s.team && p !== s.taker && S.rules.beyond(p)) note(wrong.off, `${name(p)} ${(p.x * d - S.rules.line(s.team)).toFixed(2)} m`);
    for (const q of P) if (q.id > p.id) { const l = hyp(p.x - q.x, p.z - q.z), both = men.includes(p) && men.includes(q); if (both) { if (l < SHOULDER - 0.01) note(wrong.line, `${name(p)}-${name(q)} ${l.toFixed(2)} m`); continue; } nearest = Math.min(nearest, l); if (l < ROOM) note(p === g || q === g ? wrong.keeper : wrong.close, `${name(p)}-${name(q)} ${l.toFixed(2)} m`); }
    if (men.length >= 3 && p.team === s.team) for (const m of men) if (hyp(p.x - m.x, p.z - m.z) < LAW.WALL) note(wrong.own, `${name(p)}-${name(m)}`);
    if (men.length && p.idx && p !== s.taker && !men.includes(p)) { const f = (p.x - s.x) / (gx - s.x); if (f > 0.05 && f < 1 && Math.abs(p.z - s.z * (1 - f)) < F.GW * f + FREE - 0.01) note(wrong.view, name(p)); }
    if (p !== s.taker) { const dx = s.x - s.taker.x, dz = s.z - s.taker.z, k = Math.max(0, Math.min(1, ((p.x - s.taker.x) * dx + (p.z - s.taker.z) * dz) / (dx * dx + dz * dz))), l = hyp(p.x - s.taker.x - dx * k, p.z - s.taker.z - dz * k); if (l < 0.8) note(wrong.run, `${name(p)} ${l.toFixed(2)} m`); }
    if (Math.abs(p.x) > F.HX - 0.05 && Math.abs(p.z) < F.GW + 0.3) note(wrong.pitch, `${name(p)} ağda`);
  }
  if (men.length) { const r = S.refs[0]; if (Math.abs(r.x) > F.HX || Math.abs(r.z) > F.HZ || P.some((p) => hyp(p.x - r.x, p.z - r.z) < 1)) note(wrong.ref, `${(r.x * d).toFixed(1)},${(r.z * d).toFixed(1)}`); }
  if (men.length > 1) for (const m of men) if (Math.min(...men.filter((q) => q !== m).map((q) => hyp(q.x - m.x, q.z - m.z))) > SHOULDER + 0.01) note(wrong.line, `${name(m)} kopuk`);
}

const pairs = FORMS.flatMap((a) => FORMS.map((b) => [a, b] as [Form, Form])), box = (u: number, w: number) => F.HX - u < F.BOXX && Math.abs(w) < F.BOXZ;
const FAR = [-40, -25, -10, 0, 8, 16].flatMap((u) => [-30, -16, -5, 4, 14, 26].map((w) => [u, w])), NEAR = [19, 23, 26, 30, 33.5].flatMap((u) => [-25, -17, -9, -3, 0, 5, 9, 14, 21].map((w) => [u, w])), TIGHT = [36, 40, 44, 47, 49.4].flatMap((u) => [-31, -24, -20, 20, 22, 28].map((w) => [u, w])), INSIDE = [35, 38, 41, 44, 47].flatMap((u) => [-18, -12, -8, -3, 0, 4, 7, 10, 15].map((w) => [u, w]));
const all: Spot[] = pairs.flatMap((forms) => ([0, 1] as const).flatMap((team) => [false, true].flatMap((flip) => [...FAR, ...NEAR, ...TIGHT, ...INSIDE].flatMap(([u, w]) => (box(u, w) ? (['backpass'] as const) : (['foul', 'offside'] as const)).map((why) => ({ forms, team, flip, u, w, why }))))));
for (const forms of pairs) for (const out of [1, 2]) for (const [u, w] of [[23, 9], [30, -3], [33.5, 14], [44, 22], [44.5, 3], [0, 4]]) all.push({ forms, team: 0, flip: false, u, w, why: box(u, w) ? 'backpass' : 'foul', out });

console.log('YERLEŞİM'); for (const s of all) look(s, place(s)); const n = `${all.length} serbest vuruş`;
check('rakip 9,15 m uzakta, ya da direkler arasında kendi çizgisinde', wrong.away, `${n}, en yakın ${least.toFixed(2)} m`); check('kimse kimsenin üstünde değil', wrong.close, `en yakın iki adam ${nearest.toFixed(2)} m`); check('kaleciye kimse yapışmaz', wrong.keeper, n);
check('baraj omuz omuza, arada boşluk yok', wrong.line, `${walls} baraj`); check('hücumcu barajdan 1 m uzakta', wrong.own, `${walls} baraj`); check('top ile kale arasında yalnız baraj ve kaleci', wrong.view, `${walls} baraj`); check('herkes sahada', wrong.pitch, n); check('kimse ofsaytta beklemez', wrong.off, n); check('vuranın koşu yolu açık', wrong.run, n); check('hakem sahada ve kimseye yapışmaz', wrong.ref, `${walls} baraj`);


console.log('\nBEKLEYİŞ');
{ // nobody holds an arrow: from the moment they stand until boot meets ball
  const slid: string[] = [], jumped: string[] = []; let most = 0, k = 0; for (const forms of pairs) for (const team of [0, 1] as const) for (const [u, w] of [[-5, 20], [8, 4], [23, 9], [24, -3], [30, 9], [30, 0], [33.5, -14], [44, 22], [49.4, 24], [44.5, 0], [44.5, 6], [40, -8]]) {
    const at: Spot = { forms, team, flip: false, u, w, why: box(u, w) ? 'backpass' : 'foul', human: true }, S = place(at), from = S.ps.map((p) => [p.x, p.z]); k++;
    for (let i = 0; i < 150 && S.phase === 'setpiece' && !S.set!.taker.kick; i++) { const was = S.ps.map((p) => [p.x, p.z]); S.step(DT, NONE); S.ps.forEach((p, j) => { if (hyp(p.x - was[j][0], p.z - was[j][1]) > 9 * DT) jumped.push(`${say(at)}: ${name(p)}`); }); }
    for (const p of S.ps) if (p !== S.set!.taker && (p.idx || S.set!.wall) && p !== S.gk(team)) { const l = hyp(p.x - from[p.id][0], p.z - from[p.id][1]); most = Math.max(most, l); if (l > 0.05) slid.push(`${say(at)}: ${name(p)} ${l.toFixed(2)} m`); }
  }
  check('düdükten vuruşa kadar kimse itilmez, kaymaz', slid, `${k} bekleyiş, en çok ${most.toFixed(3)} m`); check('kimse ışınlanmaz', jumped, `${k} bekleyiş`);
}
{ // the same whistle, the same places
  const print = () => JSON.stringify(place({ forms: ['4-3-3', '3-5-2'], team: 0, flip: false, u: 30, w: 9, why: 'foul' }).ps.map((p) => [p.x, p.z, p.face])); check('aynı düdük aynı yerleşim', print() === print() ? [] : ['farklı'], '2 kez');
}
console.log(`\n${bad ? `${bad} HATA` : 'hepsi tamam'}, ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exit(bad ? 1 : 0);
