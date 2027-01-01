// node --experimental-transform-types tools/lowcross.ts [matches] - the diving header: when does he throw himself at a low cross, when does he volley it, when does he miss it, and what does it look like?
// 1. the rule: how far the ball passes in front of him; 2. what is none for a dive; 3. the whole move through the buttons: A out wide, D; 4. rivals; 5. the flight in numbers; 6. on the real skeleton and skin; 7. how often in matches; 8. one move, picture by picture
// Every step is a real one, everything a person does goes through the buttons. Every limit is checked; the exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, MATCHES = +(process.argv[2] ?? 48), hyp = Math.hypot, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** measured here on purpose, not imported from the game */
const LIMIT = {
  /** m/s: faster than that nobody flies, and so much his own legs change his speed in one step */ fast: 10, push: 0.75, /** degrees between his flight and his run, and to the ball's way off his chest */ side: 30, turned: 80,
  /** m from the ball until he is up, least and most: whoever is brought down at a sprint slides as far */ slide: [0.8, 4.5], /** m between forehead and ball in the picture of the contact, as in contacts.ts */ gap: 0.08, /** m of his skin in the turf, as in rise.ts */ deep: 0.08,
  /** dives per match, and how far shots and goals per match may be from what they were: 48 matches are off by 0.6 and 0.4 with nothing but another seed, twice that is a change */ often: [0.1, 1], shots: 1.2, goals: 0.8,
};
/** the same matches with the old rule, a coin tossed for every low ball: per 48 matches, everybody equal then as now */
const BEFORE = { dives: 24, shots: 397, goals: 156 };
let bad = 0; const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); };
const row = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '), tally = (a: string[]) => { const o: Record<string, number> = {}; for (const k of a) o[k] = (o[k] ?? 0) + 1; return o; }, span = (a: number[], n = 2) => `${Math.min(...a).toFixed(n)}-${Math.max(...a).toFixed(n)}`;
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
const flies = (p: Pl) => p.state === 'kick' && p.clip.startsWith('diveheader');

// ---------------------------------------------------------------- the scenes
const SEATS: Record<string, readonly Side[]> = { 'tek kişi': [0], 'karşılıklı': [0, 1], 'aynı takım': [0, 0] };
/** everybody out of the way, `p` runs at goal `d` from `x` metres before the line, `z` metres off the middle, with `v` m/s */
function stage(seed: number, d: 1 | -1, x: number, z: number, v: number, seats: readonly Side[] = [0], human = true, team = seats.at(-1)!) {
  const s = new Sim({ half: 6000, difficulty: 0.76, seed, human, seats }, [0.8, 0.8]), p = s.ps[team * 11 + 9]; s.dir = team ? [-d, d] : [d, -d]; s.set = null; s.setPhase('play'); for (const q of s.ps) { s.resetTo(q); q.x = s.dir[q.team] * (!q.idx ? -49 : q.team === team ? -30 : -12); q.z = q.idx ? (q.idx - 5.5) * 5 : 0; }
  Object.assign(p, { x: d * (F.HX - x), z, face: (Math.PI / 2) * d, vx: d * v }); s.sinceKick = s.now = 1; s.tick = 4; return { s, p, team };
}
/** the four ways it can go: both goals, both wings */ const ways = (n: number) => Array.from({ length: n }, (_, i) => ({ seed: 100 + i, d: (i % 2 ? 1 : -1) as 1 | -1, w: (i % 4 < 2 ? 1 : -1) as 1 | -1 }));
/** what he has done with it, in the words of the table */
function listen(s: Sim, p: Pl) { const o = { what: '' }, emit = s.emit.bind(s); s.emit = (e) => { emit(e); if (o.what) return; if (e.e === 'kick' && e.p === p) o.what = flies(p) ? 'uçan kafa' : e.kind === 'volley' ? 'vole' : e.kind; else if (e.e === 'trap' && e.p === p) o.what = 'kontrol'; }; return o; }

interface Loose { v: number; /** m the ball passes in front of where his run takes him */ gap: number; y?: number; /** m/s it comes with, degrees from his run: 90 = square from the side, 180 = into his face, 0 = from behind */ pace?: number; from?: number; /** s before the ball gets there that D goes down */ early?: number; goalX?: number }
/** a ball nobody has sent to him crosses his way: what the rule alone makes of it */
function loose(c: Loose, n = 16) {
  return ways(n).map(({ seed, d, w }) => {
    const N = 30, { s, p } = stage(seed, d, c.goalX ?? 14, 0, c.v), I = newInput(), b = s.ball, o = listen(s, p), X = p.x + d * (c.v * N * DT + c.gap), a = (c.from ?? 90) / DEG, L = (c.pace ?? 20) * N * DT, x0 = X + d * -Math.cos(a) * L, z0 = w * Math.sin(a) * L; s.putBall(x0, z0); b.y = 0.6; b.last = s.ps[8]; b.lastTeam = 0; (s as any).launch(X, c.y ?? 0.8, 0, N * DT); s.sinceKick = 0.4; let up = false;
    for (let j = 0; j < N + 20 && !o.what; j++) { s.ctrl = p; I.mx = c.v ? d : 0; I.sprint = c.v > 7; hold(I, 'shoot', j >= N - (c.early ?? 0.5) * 60 && j < N - (c.early ?? 0.5) * 60 + 15); s.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; s.events.length = 0; up ||= flies(p); } return o.what || (up ? 'boşa uçtu' : 'yetişemedi');
  });
}

interface Move {
  seed: number; d: 1 | -1; w: 1 | -1; seats?: string; /** nobody plays them */ cpu?: boolean; /** the runner: metres before the line, m/s */ x: number; v: number; /** who crosses it: metres before the line, metres off the middle */ deep: number; wide: number; /** s from the boot of the crosser to D */ press: number; /** arrow for the corner, 1 = near post */ az?: number;
  /** a rival at his shoulder; three on their feet right behind the ball; one running across the grass he slides over. The last two know from the same move without them (`ref`) where that is */ foe?: 'omuzda' | 'önünde' | 'yoluna koşan'; ref?: Film; /** the ball is pushed off its way once he is in the air */ push?: number; eye?: (s: Sim, p: Pl, step: number, left: number) => void;
}
interface Frame { x: number; z: number; vx: number; vz: number; face: number; state: string; dive: boolean; t: number; done: boolean; ball: [number, number, number]; press: boolean; foe: [number, number, string, number] }
interface Film { what: string; /** steps: the ball leaves the crosser, he leaves the ground, he meets it, he is up again */ left: number; off: number; met: number; up: number; f: Frame[]; /** the way of the header off his chest, degrees; m/s; it goes into the goal */ turned: number; pace: number; on: boolean; fine: boolean; z: number }
/** the whole move: a cross tapped with A out wide, D for the man in the middle */
function move(c: Move): Film {
  const seats = SEATS[c.seats ?? 'tek kişi'], { s, p, team } = stage(c.seed, c.d, c.x, 0, c.v, seats, !c.cpu, c.cpu ? 0 : undefined), by = s.ps[team * 11 + 8], foe = s.ps[(1 - team) * 11 + 3], b = s.ball, I = seats.map(() => newInput()), J = I.at(-1)!, K = seats.length > 1 && !team ? I[0] : J, me = s.people.all.at(-1)!, o = listen(s, p), out: Film = { what: '', left: -1, off: -1, met: -1, up: -1, f: [], turned: 0, pace: 0, on: false, fine: false, z: 0 };
  Object.assign(by, { x: c.d * (F.HX - c.deep), z: c.w * c.wide, face: c.w > 0 ? Math.PI : 0 }); s.putBall(by.x, by.z); s.gain(by); if (!c.cpu) { me.man = by; if (K !== J) { me.man = p; s.people.all[0].man = by; } } else s.startKick(by, 'cross', 0.2, 0, -c.w, p);
  let aside = 0; const guide = s.clinch.guide.bind(s.clinch); s.clinch.guide = (dt) => { if (aside && foe.state === 'move') { foe.wx = 0; foe.wz = aside; foe.run = true; foe.shuffle = false; } guide(dt); };      // he runs straight on, whatever else he would like to do
  const emit = s.emit.bind(s); let j = 0; s.emit = (e) => { emit(e); if (e.e === 'kick' && e.p === by) out.left = j; if (e.e === 'kick' && e.p === p && out.met < 0) { const G = s.reach(s.goalX(team)); out.met = j; out.turned = Math.abs(wrap(Math.atan2(b.vx, b.vz) - p.face)) * DEG; out.pace = hyp(b.vx, b.vz); out.on = !!G && Math.abs(G.z) < F.GW && G.y < F.GH; out.z = G ? G.z * c.w : 99; } if (e.e === 'perfect' && e.p === p) out.fine = true; };
  for (; j < 330; j++) {
    const left = out.left < 0 ? -1 : j - out.left; if (left < 0) Object.assign(p, { x: c.d * (F.HX - c.x), z: 0, vx: c.d * c.v, vz: 0, face: (Math.PI / 2) * c.d });      // he comes in at full pace when the ball is struck
    if (K !== J) { K.mx = 0; K.mz = left < 0 ? -c.w : 0; } J.mx = left < 0 && K === J ? 0 : c.v && out.met < 0 ? c.d : 0; J.mz = left < 0 && K === J ? -c.w : left > 0 && c.az ? c.az * c.w : 0; J.sprint = c.v > 6 && left > 0;
    const D = left >= Math.round(c.press * 60) && left < Math.round(c.press * 60) + 15; if (!c.cpu) { hold(K, 'lob', j >= 4 && j < 8); hold(J, 'shoot', D); }
    if (c.foe === 'omuzda' && !flies(p)) Object.assign(foe, { x: p.x - c.d * 0.35, z: p.z - c.w * 0.72, vx: p.vx, vz: p.vz, face: p.face, state: 'move', wx: c.d, wz: 0 });
    if (c.foe === 'önünde' && left > 0 && out.off < 0) { const q = c.ref!.f[c.ref!.met], sn = Math.sin(q.face), cs = Math.cos(q.face); [-0.9, 0, 0.9].forEach((k, i) => Object.assign(s.ps[(1 - team) * 11 + 2 + i], { x: q.x + sn * 1.15 + cs * k, z: q.z + cs * 1.15 - sn * k, vx: 0, vz: 0, wx: 0, wz: 0, state: 'move', face: q.face + Math.PI, cool: 9 })); }
    if (c.foe === 'yoluna koşan' && out.met > 0) { const q = c.ref!.f[c.ref!.met + 30]; if (j === out.met + 1) Object.assign(foe, { x: q.x, z: q.z - c.w * 3, vx: 0, vz: c.w * 6.5, face: c.w > 0 ? 0 : Math.PI, state: 'move' }); aside = c.w; }
    if (c.push && out.off > 0 && j === out.off + 3) b.vy += c.push; s.step(DT, I); for (const q of I) for (const k of BTNS) q[k].pressed = q[k].released = false; if (out.off < 0 && flies(p)) out.off = j; if (out.off > 0 && out.up < 0 && !flies(p)) out.up = j; c.eye?.(s, p, j, left); s.events.length = 0;
    out.f.push({ x: p.x, z: p.z, vx: p.vx, vz: p.vz, face: p.face, state: p.state, dive: flies(p), t: p.t, done: !!p.kick?.done, ball: [b.x, b.y, b.z], press: D, foe: [foe.x, foe.z, foe.state, foe.leap] }); if (out.off < 0 ? o.what && j > (out.met < 0 ? 0 : out.met) + 5 : out.up > 0 && j > out.up + 20) break; if (left > 90 && out.off < 0) break;
  }
  out.what = o.what || (out.off > 0 ? 'boşa uçtu' : 'yetişemedi'); return out;
}
/** the plain example of this file: whoever wants to look at it picture by picture begins here */
const EXAMPLE: Move = { seed: 100, d: 1, w: 1, x: 17, v: 7, deep: 6, wide: 16, press: 0.1, az: 1 };
const many = (c: Partial<Move>, n = 24) => ways(n).map((q, i) => move({ ...EXAMPLE, x: 15 + (i % 5), ...q, ...c })), share = (a: Film[], what: string) => a.filter((f) => f.what === what).length / a.length, words = (a: Film[]) => row(tally(a.map((f) => f.what)));

// ---------------------------------------------------------------- 1. and 2.
console.log('1. KURAL  (sahipsiz alçak top koşu yoluna dik geçer, D erken; fark = topun, koşusunun onu götürdüğü yerin kaç metre önünden geçtiği)'); {
  const GAPS = [0, 0.3, 0.6, 0.9, 1.2, 1.6, 2, 2.4]; for (const v of [5.5, 8.5]) for (const y of [0.75, 1.05]) {
    const rows = GAPS.map((gap) => loose({ v, gap, y })), first = rows.map((r) => r[0]); console.log(`  ${v} m/s, ${y} m yüksek:  ${GAPS.map((g, i) => `${g.toFixed(1)} ${first[i]}`).join('  ')}`);
    const dive = first.indexOf('uçan kafa'), last = first.lastIndexOf('uçan kafa'); check('aynı koşu ve aynı top hep aynı sonucu verir, iki kalede ve iki kanatta', rows.every((r) => new Set(r).size === 1), rows.map((r) => new Set(r).size).join('/')); check('yakın top vole, bir adım öndeki uçan kafa, daha uzağı değil', dive > 0 && first.slice(0, dive).every((k) => k === 'vole') && first.slice(dive, last + 1).every((k) => k === 'uçan kafa') && last < GAPS.length - 1, `uçan kafa ${GAPS[dive]}-${GAPS[last]} m`);
  }
  // nothing in between may swallow the button: where the volley ends the dive begins, whatever step the ball is in when it gets there
  const fine = Array.from({ length: 25 }, (_, i) => i / 20), seam = [5.5, 8.5].flatMap((v) => [0.75, 0.9, 1.05].flatMap((y) => fine.map((gap) => ({ v, y, gap, r: loose({ v, y, gap }, 4) })))), lost = seam.filter(({ r }) => r.some((k) => k !== 'vole' && k !== 'uçan kafa')); check('vole ile uçan kafa arasında hiçbir D yutulmaz', !lost.length, lost.length ? lost.slice(0, 6).map(({ v, y, gap, r }) => `${v} m/s, ${y} m, ${gap.toFixed(2)} m önde: ${row(tally(r))}`).join('; ') : `${seam.length} fark, 0-${fine.at(-1)} m, beşer santimetre`);
  const late = [0.5, 0.42, 0.34, 0.26, 0.18].map((early) => [early, loose({ v: 5.5, gap: 0.9, early })[0]] as const); console.log(`  D toptan kaç saniye önce:  ${late.map(([t, k]) => `${t.toFixed(2)} ${k}`).join('  ')}`); check('erken D uçurur, geç D uçurmaz', late[0][1] === 'uçan kafa' && late.slice(2).every(([, k]) => k !== 'uçan kafa'), 'sınır 0.35-0.45 s');
}
console.log('\n2. UÇUŞA UYMAYAN TOP  (D hep erken)'); {
  const cases: [string, Loose][] = [['duruyor', { v: 0, gap: 0.9 }], ['yürüyor', { v: 2.5, gap: 0.9 }], ['ayağına düşüyor', { v: 5.5, gap: 0.1, y: 0.7 }], ['yerden', { v: 5.5, gap: 0.9, y: 0.25 }], ['baş hizasında', { v: 5.5, gap: 0.9, y: 1.75 }], ['arkadan geliyor', { v: 5.5, gap: 0.9, from: 20 }], ['ağır', { v: 5.5, gap: 0.9, pace: 6 }], ['kaleye 26 m', { v: 5.5, gap: 0.9, goalX: 26 }]];
  for (const [name, c] of cases) { const r = loose(c); check(name, !r.includes('uçan kafa') && !r.includes('boşa uçtu'), row(tally(r))); }
}

// ---------------------------------------------------------------- 3. to 5.
console.log('\n3. TUŞLARLA  (kanatta A\'ya dokun, içeri koşan adamla D; saniye = topun ortadan çıkışından sonra)'); const seen: Film[] = []; {
  for (const wide of [12, 16, 20]) { const run = [0, 0.13, 0.35, 0.5].map((press) => many({ wide, press })), stand = many({ wide, v: 0, x: 11, deep: 10 }); seen.push(...run[0], ...run[1]); console.log(`  kanat ${wide} m:  koşan ${[0, 0.13, 0.35, 0.5].map((t, i) => `D ${t.toFixed(2)}: ${words(run[i])}`).join('  |  ')}  |  duran: ${words(stand)}`); check('koşan ve erken basan uçar, geç basan ve duran voleye kalır', share(run[0], 'uçan kafa') > 0.9 && share(run[1], 'uçan kafa') > 0.75 && share(run[3], 'uçan kafa') === 0 && share(stand, 'uçan kafa') === 0, `%${Math.round(100 * share(run[0], 'uçan kafa'))}, %${Math.round(100 * share(run[1], 'uçan kafa'))}, %${Math.round(100 * share(run[3], 'uçan kafa'))}, %${Math.round(100 * share(stand, 'uçan kafa'))}`); }
  const cpu = many({ cpu: true }); seen.push(...cpu); check('bilgisayar da aynı ortaya uçar', share(cpu, 'uçan kafa') > 0.5, `${words(cpu)}; o ancak kaleye 15 m kala vurmaya karar verir`);
  const groups = [...Object.keys(SEATS).map((seats) => ({ seats })), { d: 1 as const }, { d: -1 as const }, { w: 1 as const }, { w: -1 as const }].map((c) => many(c)); seen.push(...groups.flat()); check('bir ve iki kişi, iki kale, iki kanat: aynı hareket', groups.every((a) => share(a, 'uçan kafa') > 0.9), groups.map((a) => Math.round(100 * share(a, 'uçan kafa'))).join('/') + ' %');
  const near = many({ az: 1 }), far = many({ az: -1 }), m = (a: Film[]) => { const z = a.filter((f) => f.met > 0 && f.z < 90).map((f) => f.z); return z.reduce((x, y) => x + y, 0) / z.length; }; check('ok köşeyi seçer', m(near) > 1.2 && m(far) < -1.2, `yakın ${m(near).toFixed(2)} m, uzak ${m(far).toFixed(2)} m`);
  const same = [0, 1].map(() => JSON.stringify(move(EXAMPLE))); check('aynı tohum aynı film', same[0] === same[1], `${same[0].length} harf`);
}
console.log('\n4. RAKİP'); {
  const plain = ways(24).map((q, i): Move => ({ ...EXAMPLE, x: 15 + (i % 5), ...q })).map((c) => ({ c, ref: move(c) })).filter(({ ref }) => ref.met > 0 && ref.off > 0), again = (o: Partial<Move>) => plain.map(({ c, ref }) => move({ ...c, ref, ...o })), side = again({ foe: 'omuzda' }), front = again({ foe: 'önünde' }), cross = again({ foe: 'yoluna koşan' });
  check('omzundaki rakip uçuşa engel değil', side.filter((f) => f.off > 0).length / side.length > 0.7, words(side)); check('topun dibinde duran rakiplerin ayağına dalmaz', front.every((f) => f.off < 0), words(front));
  const go = cross.filter((f) => f.met > 0 && f.off > 0), after = go.flatMap((f) => f.f.slice(f.met + 2, f.up)); const leapt = go.filter((f) => f.f.slice(f.met + 2, f.up).some((q) => q.foe[3] > 0)).length; check('kayarken yoluna koşan rakibi süpürmez', go.length > 12 && leapt > 0 && after.every((q) => q.foe[2] === 'move'), `${go.length} uçuş, ${leapt} rakip üstünden atladı, düşen ${after.some((q) => q.foe[2] !== 'move') ? 'var' : 'yok'}`);
  const miss = again({ push: 4 }).filter((f) => f.off > 0); check('havadayken yolu değişen topu çekmez, ıska geçer', miss.length > 12 && miss.every((f) => f.what === 'boşa uçtu'), words(miss));
}
console.log('\n5. UÇUŞ'); {
  const D = seen.filter((f) => f.off > 0 && f.up > 0), air = D.map((f) => (f.met < 0 ? 0 : f.met - f.off) * DT).filter((t) => t > 0), step = D.flatMap((f) => f.f.slice(f.off, f.up).map((q, i) => ({ q, o: f.f[f.off + i - 1] }))), v = (q: Frame) => hyp(q.vx, q.vz);  check('hızı sıçramaz: koşudan uçuşa, uçuştan çime', step.every(({ q, o }) => hyp(q.vx - o.vx, q.vz - o.vz) < LIMIT.push), `adımda en çok ${Math.max(...step.map(({ q, o }) => hyp(q.vx - o.vx, q.vz - o.vz))).toFixed(2)} m/s, en hızlı ${Math.max(...step.map(({ q }) => v(q))).toFixed(1)} m/s`); check('kimse koşudan hızlı uçmaz', step.every(({ q }) => v(q) < LIMIT.fast), `sınır ${LIMIT.fast}`);
  check('yalnız öne uçar', step.every(({ q }) => v(q) < 0.5 || Math.abs(wrap(Math.atan2(q.vx, q.vz) - q.face)) * DEG < LIMIT.side), `gövdeden en çok ${Math.max(...step.filter(({ q }) => v(q) > 0.5).map(({ q }) => Math.abs(wrap(Math.atan2(q.vx, q.vz) - q.face)) * DEG)).toFixed(0)}°`); const hit = D.filter((f) => f.met > 0); check('top göğsünün önüne gider', hit.every((f) => f.turned < LIMIT.turned), `en çok ${Math.max(...hit.map((f) => f.turned)).toFixed(0)}°, ${span(hit.map((f) => f.pace), 1)} m/s, %${Math.round((100 * hit.filter((f) => f.on).length) / hit.length)} kaleye`);
  const slid = D.filter((f) => f.met > 0).map((f) => { const a = f.f[f.met], b = f.f[f.up - 1]; return hyp(b.x - a.x, b.z - a.z); }); check('gövdesi üstünde doğal kayar', slid.every((m) => m > LIMIT.slide[0] && m < LIMIT.slide[1]), `toptan sonra ${span(slid)} m, havada ${span(air)} s, yerden kalkıp koşana kadar ${span(D.map((f) => (f.up - f.off) * DT))} s`);
}

// ---------------------------------------------------------------- 6. what it looks like: the real Actors with real bones and the real skin, only shaders and canvas are left out
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8'))])); W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player'].bones), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();
const BIN = readFileSync(new URL('../public/assets/player.bin', import.meta.url)), M = PACK.player, buf = BIN.buffer.slice(BIN.byteOffset, BIN.byteOffset + BIN.length) as ArrayBuffer, BONE: string[] = M.bones.map((b: any) => b.n), REST = M.bones.map((b: any) => b.j as number[]), at = (n: string) => M['lod0.' + n], POS = new Float32Array(buf, at('position').o, at('position').n * 3), SI = new Uint8Array(buf, at('skinIndex').o, at('skinIndex').n * 4), SW = new Uint8Array(buf, at('skinWeight').o, at('skinWeight').n * 4);
const PART = Array.from({ length: POS.length / 3 }, (_, i) => { let k = 0; for (let j = 1; j < 4; j++) if (SW[i * 4 + j] > SW[i * 4 + k]) k = j; const n = BONE[SI[i * 4 + k]]; return /^hand|^fore|^arm/.test(n) ? 'kol' : /^(foot|toe)/.test(n) ? 'ayak' : /^(shin|thigh)/.test(n) ? 'bacak' : /^(head|neck)/.test(n) ? 'baş' : 'gövde'; }), ROW = new Float64Array(BONE.length * 4), _m = new THREE.Matrix4();
/** the lowest point of every part of his skin, m over the turf */
function lows(a: any): Record<string, number> {
  const G: Rig = a.view.rig, sy = a.view.root.scale.y, o: Record<string, number> = {}; BONE.forEach((_, b) => { const e = _m.makeRotationFromQuaternion(G.wq[b]).elements, r = REST[b]; ROW[b * 4] = e[1]; ROW[b * 4 + 1] = e[5]; ROW[b * 4 + 2] = e[9]; ROW[b * 4 + 3] = G.wp[b].y - e[1] * r[0] - e[5] * r[1] - e[9] * r[2]; });
  for (let i = 0; i < PART.length; i++) { let y = 0; for (let k = 0; k < 4; k++) { const w = SW[i * 4 + k]; if (w) { const b = SI[i * 4 + k] * 4; y += (w / 255) * (ROW[b] * POS[i * 3] + ROW[b + 1] * POS[i * 3 + 1] + ROW[b + 2] * POS[i * 3 + 2] + ROW[b + 3]); } } o[PART[i]] = Math.min(o[PART[i]] ?? 9, y * sy); } return o;
}
interface Pic { step: number; low: Record<string, number>; /** m between forehead and ball */ gap: number; head: number[]; hips: number[]; /** degrees his trunk leans */ lean: number; Q: number[][] }
/** a move and his body in every step of it */
function shoot(c: Move): { film: Film; pics: Pic[] } {
  let A: any = null; const pics: Pic[] = [], v = new V3(), film = move({ ...c, eye: (s, p, step) => {
    if (!A) { A = new Actors(s, TEAM, TEAM); A.sync(true); } else A.update(DT, 1, CAM, step * DT, 900); const a = A.a[p.id], J = (n: string, y = 0, z = 0) => A.joint(a, a.view.rig.idx[n], v, 0, y, z).toArray() as number[], lo = J('head', 0.02), hi = J('head', 0.15, 0.01), b = A.ball, u = hi.map((x, i) => x - lo[i]), w = [b.x, b.y, b.z].map((x, i) => x - lo[i]), t = Math.max(0, Math.min(1, (u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / (u[0] ** 2 + u[1] ** 2 + u[2] ** 2)));
    const hips = J('hips'), neck = J('neck'); pics.push({ step, low: lows(a), gap: hyp(...w.map((x, i) => x - u[i] * t)) - 0.11 - F.BALL, head: hi, hips, lean: DEG * Math.acos(Math.min(1, (neck[1] - hips[1]) / hyp(...neck.map((x, i) => x - hips[i])))), Q: a.view.rig.list.map((o: any) => o.quaternion.toArray()) }); A.prev();
  } }); return { film, pics };
}
console.log('\n6. GÖRÜNTÜ  (gerçek iskelet ve deri)'); const shown = shoot(EXAMPLE); {
  const all = [shown, ...ways(11).flatMap((q, i) => [shoot({ ...EXAMPLE, ...q, x: 15 + (i % 5), wide: 12 + (i % 3) * 4 })])].filter(({ film }) => film.met > 0 && film.off > 0), of = (g: (o: { film: Film; pics: Pic[] }) => number[]) => all.flatMap(g), during = (o: { film: Film; pics: Pic[] }) => o.pics.slice(o.film.off, o.film.up);
  const gap = of(({ film, pics }) => [pics[film.met].gap]), lean = of(({ film, pics }) => [pics[film.met].lean]); check('alnı topa değer', all.length > 9 && gap.every((g) => Math.abs(g) < LIMIT.gap), `${all.length} uçuş, aralık ${span(gap.map((g) => g * 100), 0)} cm`); check('temasta öne uzanmış', lean.every((a) => a > 60 && a < 105), `gövde ${span(lean, 0)}° eğik`);
  const deep = of((o) => during(o).map((q) => -Math.min(...Object.values(q.low)))); check('çimin içine girmez', Math.max(...deep) < LIMIT.deep, `en çok ${(Math.max(...deep) * 100).toFixed(1)} cm`); const lay = of(({ film, pics }) => pics.slice(film.met + 20, film.met + 32).map((q) => q.low['gövde'])); check('gövdesi üstünde kayar, havada asılı kalmaz', Math.max(...lay) < 0.05, `gövde çimden ${span(lay.map((x) => x * 100), 0)} cm`);
  const snap = of((o) => { const P = during(o); return P.slice(2).map((q, i) => Math.max(...q.Q.map((a, j) => { const an = (x: number[], y: number[]) => 2 * DEG * Math.acos(Math.min(1, Math.abs(x[0] * y[0] + x[1] * y[1] + x[2] * y[2] + x[3] * y[3]))); return an(a, P[i + 1].Q[j]) - an(P[i + 1].Q[j], P[i].Q[j]); }))); }); check('hiçbir eklem bir resimden ötekine sıçramaz', Math.max(...snap) < 30, `en çok ${Math.max(...snap).toFixed(0)}°`);
  const end = of(({ film, pics }) => [pics[film.up].hips[1]]), climb = of((o) => during(o).slice(1).map((q, i) => (q.hips[1] - during(o)[i].hips[1]) / DT)); check('koşuya ayakta döner', end.every((y) => y > 0.7), `kalça ${span(end)} m, en hızlı yükseliş ${Math.max(...climb).toFixed(1)} m/s`);
}

// ---------------------------------------------------------------- 7. matches of the computer against itself
console.log(`\n7. MAÇLAR  (bilgisayar bilgisayara, ${MATCHES} maç)`); {
  let dives = 0, met = 0, goals = 0, shots = 0, all = 0, volleys = 0, crosses = 0, wrong = 0; for (let g = 0; g < MATCHES; g++) {
    const s = new Sim({ half: 110, difficulty: 0.76, seed: 900 + g, human: false }, [0.8, 0.8]), I = newInput(), up = new Set<Pl>(); s.setPhase('kickoff'); let from = -9; const emit = s.emit.bind(s);
    s.emit = (e) => { emit(e); if (e.e === 'kick') { if (e.kind === 'cross') crosses++; if (e.kind === 'volley') volleys++; if (flies(e.p)) { met++; from = s.now; } else from = -9; } if (e.e === 'goal' && s.now - from < 3) goals++; };
    for (let j = 0; j < 60 * 245 && s.phase !== 'full'; j++) { s.step(DT, I); s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.5) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); for (const p of s.ps) if (!flies(p)) up.delete(p); else { if (!up.has(p)) { up.add(p); dives++; } const v = hyp(p.vx, p.vz); if (v > 0.5 && !p.kick!.done && (v > LIMIT.fast || Math.abs(wrap(Math.atan2(p.vx, p.vz) - p.face)) * DEG > 45)) wrong++; } }
    shots += s.stats.shots[0] + s.stats.shots[1]; all += s.score[0] + s.score[1];
  }
  const per = (n: number, m = MATCHES) => (n / m).toFixed(2); console.log(`  uçan kafa maç başına ${per(BEFORE.dives, 48)} > ${per(dives)}  (${dives} uçuş, ${met} temas, ${goals} gol; ${crosses} orta, ${volleys} vole), şut ${per(BEFORE.shots, 48)} > ${per(shots)}, gol ${per(BEFORE.goals, 48)} > ${per(all)}`);
  check('seyrek ama görülür', dives / MATCHES > LIMIT.often[0] && dives / MATCHES < LIMIT.often[1], `maç başına ${LIMIT.often.join('-')}`); check('şut ve gol dengesi yerinde', Math.abs(shots / MATCHES - BEFORE.shots / 48) < LIMIT.shots && Math.abs(all / MATCHES - BEFORE.goals / 48) < LIMIT.goals, `sınır ${LIMIT.shots} şut, ${LIMIT.goals} gol`); check('geri ya da yana uçan yok', !wrong, `${wrong} adım`);
}

// ---------------------------------------------------------------- 8. the example
console.log(`\n8. KARE KARE  (tohum ${EXAMPLE.seed}; koşan ${EXAMPLE.x} m'den ${EXAMPLE.v} m/s, ortalayan çizgiye ${EXAMPLE.deep} m, ${EXAMPLE.wide} m kanatta; A 4 adım, D ${EXAMPLE.press} s sonra 15 adım, ok yakın köşede)`); {
  const { film, pics } = shown; check('örnek uçan kafayla biter', film.what === 'uçan kafa', film.what); const T = (j: number) => `${j} (${((j - film.left) * DT).toFixed(2)} s)`; console.log(`  orta ${T(film.left)}, havalanma ${T(film.off)}, temas ${T(film.met)}, ayakta ${T(film.up)}; ${film.pace.toFixed(1)} m/s${film.fine ? ', kusursuz' : ''}, ${film.on ? 'kaleye' : 'dışarı'}\n   adım      s  D  çizgiye     hız  gövde°  alın m  kalça m  top: önünde  yüksek  aralık cm`);
  for (const j of [film.left, film.left + 6, film.off - 6, film.off, film.off + 4, film.off + 8, film.off + 12, film.met - 2, film.met - 1, film.met, film.met + 1, film.met + 4, film.met + 8, film.met + 13, film.met + 20, film.met + 30, film.met + 40, film.met + 55, film.met + 70, film.met + 85, film.up].filter((j, i, a) => film.f[j] && pics[j] && a.indexOf(j) === i)) { const f = film.f[j], q = pics[j]; console.log(`  ${String(j).padStart(5)}  ${((j - film.left) * DT).toFixed(2).padStart(5)}  ${f.press ? 'D' : '.'}  ${(F.HX - f.x).toFixed(2).padStart(7)}  ${hyp(f.vx, f.vz).toFixed(1).padStart(6)}  ${q.lean.toFixed(0).padStart(6)}  ${q.head[1].toFixed(2).padStart(6)}  ${q.hips[1].toFixed(2).padStart(7)}  ${(f.ball[0] - f.x).toFixed(2).padStart(11)}  ${f.ball[1].toFixed(2).padStart(6)}  ${(q.gap * 100).toFixed(0).padStart(9)}`); }
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
