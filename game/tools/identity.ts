// node --experimental-transform-types tools/identity.ts [times twenty matches] - is everybody on the pitch as good as everybody else, and is he still somebody for the eye?
// 1. who they are and what they can do: names, looks, one table of abilities for every seed, side, formation, mode and difficulty; the dice an old seed was thrown with  2. every shirt number and every post through the same trials with legs, shoulder, ball and head: step by step the same
// 3. the strong foot: when it decides, that nobody waits for it, what the other one costs  4. the same man for either side  5. whole matches: neither side is worth anything
// 6. the picture on the real skeleton: trunk and arms are his own, boots, hips and the ball at his foot know nothing of it. What a club is worth, that is nothing: tools/fairclubs.ts. The exit code is 1 when a limit is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { FIELD, foot, FOOT, KEEPER, STANDARD } from '../src/game/ability.ts';
import { lineup, type Formation } from '../src/game/formation.ts';
import { SQUADS, type Character, type Squad } from '../src/game/identity.ts';
import type { Side } from '../src/game/people.ts';
import { Sim, type Config } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Ev, type Input, type KickKind, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, T0 = Date.now(), EACH = +(process.argv[2] ?? 2); let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t);
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), off = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); }, most = (a: number[]) => Math.max(...a), f2 = (x: number) => x.toFixed(2), pct = (x: number) => (x * 100).toFixed(0) + ' %';
const FORMS: Formation[] = ['4-4-2', '4-3-3', '3-5-2'], LINES = [[0], [1, 2, 3, 4], [5, 6, 7, 8], [9, 10]];
const NAMES: Record<Character, string> = { keeper: 'kaleci', stopper: 'stoper', sweeper: 'libero', back: 'bek', winger: 'kanat', star: 'yıldız', playmaker: 'oyun kurucu', engine: 'dinamo', runner: 'koşucu', target: 'pivot' }, LOOKS = (Object.keys(NAMES) as Character[]).filter((c) => c !== 'keeper');
registerHooks({ resolve: (s, c, next) => (s.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { TEAMS } = await import('../src/player/kit.ts');
/** everything a man can do, and what it has to be */
const can = (p: Pl) => [p.speed, p.skill, p.power, p.left].join(), due = (p: Pl) => { const { speed, power } = p.idx ? FIELD : KEEPER; return [speed, STANDARD, power, false].join(); };

// ------------------------------------------------------------------
head('1. KİM OLDUKLARI  adı, yüzü ve bedeni kendinin, yeteneği herkesin');
{
  const src = readFileSync(new URL('../src/game/identity.ts', import.meta.url), 'utf8'), named = [...src.matchAll(/\/\* (\S+) \*\/ man\(/g)].map((m) => m[1]);
  check('kadrolar isimleriyle aynı sırada', TEAMS.length === SQUADS.length && named.join() === TEAMS.flatMap((t) => t.players).join() && TEAMS.every((t, i) => t.squad === SQUADS[i] && t.squad.length === 11), `${TEAMS.length} kulüp, ${named.length} oyuncu`);
  const deal = (q: Squad) => LINES.map((l) => l.map((i) => q[i].as).sort().join('+')).join(' | '); check('her kulüpte aynı on görünüş, her biri kendi hattında', new Set(SQUADS.map(deal)).size === 1, deal(SQUADS[0]).split(' | ').map((l) => l.split('+').map((c) => NAMES[c as Character]).join('+')).slice(1).join(' | '));
  const all = SQUADS.flat(), KEYS = 'as,bulk,carriage,height', extra = [...new Set(all.flatMap((p) => Object.keys(p)))].filter((k) => !KEYS.split(',').includes(k)); check('kimlikte görünüşten başka bir şey yazmaz', all.every((p) => Object.keys(p).sort().join() === KEYS), extra.join(' ')); const WORTH = ['strength', 'style', 'speed', 'skill', 'power', 'traits', 'left'], told = TEAMS.flatMap((t) => WORTH.filter((k) => k in t).map((k) => `${t.short}.${k}`)); check('kulübün de gücü ya da tarzı yok', !told.length, told.join(' '));
  check('boylar ve enler ölçülerin içinde, stoper ve pivot kanattan iri', all.every((p) => p.height >= 0.965 && p.height <= 1.05 && p.bulk >= 0.98 && p.bulk <= 1.04) && SQUADS.every((q) => { const h = (c: Character) => q.find((p) => p.as === c)!; return Math.min(h('stopper').height, h('target').height) > h('winger').height + 0.04; }));
  const make = (o: Partial<Config> = {}, st?: readonly [number, number]) => new Sim({ half: 60, difficulty: 0.76, seed: 1, human: true, ...o }, st); let unlike = 0, n = 0; const posts = new Set<string>();
  for (let seed = 1; seed < 40; seed += 3) for (const a of FORMS) for (const b of FORMS) for (const human of [true, false]) { n++; const S = make({ seed, formations: [a, b], human }); for (const p of S.ps) { if (can(p) !== due(p) || 'self' in p) unlike++; if (p.idx) posts.add(p.post); } }
  check('saha oyuncularının onu da aynı: tohum, taraf, düzen, mevki ve oynayan kim olursa olsun', !unlike, `${n} maç kurulumu, ${posts.size} mevki`); check('kalecinin işi başka ama iki kalede de aynı', [true, false].every((human) => { const S = make({ human }); return can(S.gk(0)) === can(S.gk(1)); }), `hız ${KEEPER.speed}, güç ${KEEPER.power}`);
  // difficulty is about what a computer decides, never about what his men can do: from the first round of the easy cup to the final of the hard one, whoever plays, and whatever somebody hands in as the strength of the two sides
  const WHO: Partial<Config>[] = [{}, { seats: [1] }, { seats: [0, 0] }, { seats: [1, 1] }, { seats: [0, 1] }, { human: false }], odd: string[] = []; let tried = 0;
  for (const difficulty of [0.35, 0.45, 0.62, 0.76, 0.95, 0.98]) for (const o of WHO) for (const st of [undefined, [0.84, 0.7], [0.7, 0.84]] as const) { tried++; const S = make({ ...o, difficulty }, st), p = S.ps.find((p) => can(p) !== due(p) || can(p) !== can(S.ps[(p.id + 11) % 22])); if (p) odd.push(`${difficulty} ${JSON.stringify(o)} ${st ?? ''}: ${p.id} ${can(p)}`); }
  check('zorluk kimseyi iyi ya da kötü yapmaz: kim oynarsa oynasın, dışarıdan ne verilirse verilsin iki taraf birebir aynı', !odd.length, odd.slice(0, 3).join(' | ') || `${tried} maç kurulumu`);
  const against = (o: Partial<Config>) => { const S = make(o); return [0, 1].filter((t) => S.rival(t)).join(); }; check('zorluğu olan yalnız kişiye karşı oynayan bilgisayar; karşılıklı ya da iki bilgisayarda kimse', against({}) === '1' && against({ seats: [0, 0] }) === '1' && against({ seats: [1] }) === '0' && against({ seats: [0, 1] }) === '' && against({ human: false }) === '');
  // as many throws as when they were not equal: speed only for the middle and the back of a formation, then skill, power, the running cycle, the first idea, and one coin at the end
  const dice = FORMS.every((form) => [3, 71, 9001].every((seed) => { const R = new Rng(seed), S = make({ seed, formations: [form, form] }); for (const p of S.ps) { if (p.role === 'DF' || p.role === 'MF') R.next(); R.next(); R.next(); if (p.ph !== R.next() || p.think !== R.next() * 0.2) return false; } R.next(); return R.s === S.rng.s; })); check('eski tohum eski zarı atar', dice);
}

// ------------------------------------------------------------------ one man at a time
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
/** a shirt number, and the formation that gives him his place */
interface Man { idx: number; form: Formation }
/** all ten of them, and the posts only the other formations have */
const MEN: Man[] = [...Array.from({ length: 10 }, (_, i): Man => ({ idx: i + 1, form: '4-4-2' })), { idx: 6, form: '4-3-3' }, { idx: 8, form: '4-3-3' }, { idx: 4, form: '3-5-2' }], NINE = MEN[8], who = (m: Man) => `${m.idx} numara (${lineup(m.form)[m.idx].post})`;
interface Stage { S: Sim; p: Pl; /** a team-mate to pass with, when one was asked for */ pal: Pl; /** and the one who is only there so that somebody is */ help: Pl; I: Input[]; J: Input; s: number; heard: Ev[]; /** he is nobody's any more, or play has stopped: what follows is somebody else's story */ over: boolean }
/** He is alone with both keepers and whoever is asked for, and somebody plays him; `auto` = the game may give that one another man by itself, as in the settings. Whoever else is there is the same man at the same place, whatever number is under test */
function stage(m: Man, o: { side?: Side; seed?: number; stay?: number[]; pal?: boolean; auto?: boolean; left?: boolean } = {}): Stage {
  const side = o.side ?? 0, S = new Sim({ half: 600, difficulty: 0.76, seed: o.seed ?? 11, human: true, seats: [0, 1] }), s = side ? -1 : 1, I = S.people.all.map(() => newInput()), own = side * 11, his = 11 - own, p = S.ps[own + m.idx], q = S.ps[his + 9], pal = S.ps[own + (m.idx === 7 ? 6 : 7)], help = S.ps[own + (m.idx === 5 ? 8 : 5)], L = lineup('4-4-2');
  // a second person needs a man as well, and both of them somebody to change to: far away, where they are in nobody's way
  const FAR = [q, help, S.ps[his + 5]]; Object.assign(p, lineup(m.form)[m.idx], { left: !!o.left }); Object.assign(help, L[5]); if (o.pal) Object.assign(pal, L[7]);
  S.set = null; S.setPhase('play'); for (const c of S.ps) { S.resetPl(c); const far = FAR.includes(c); c.off = !(c === p || !c.idx || far || (o.pal && c === pal) || o.stay?.includes(c.id)); c.think = 9; c.ph = 0; if (far) Object.assign(c, { x: (c === q ? 30 * s : -30 * S.dir[c.team]), z: (c === q ? 12 * s : 25 * S.dir[c.team]) }); }
  for (const c of S.people.all) c.auto = !!o.auto; S.people.all[side].man = p; S.people.all[1 - side].man = q; Object.assign(p, { x: 0, z: 0, face: (Math.PI / 2) * s }); S.putBall(-30 * s, -25 * s); S.ball.lastTeam = side; S.now = S.sinceKick = 5; S.tick = 4 /* the ball is read in the very next step */; S.events.length = 0; return { S, p, pal, help, I, J: I[side], s, heard: [], over: false };
}
/** steps after which nobody played the man under test any more: from then on it is the computer that runs, whatever the arrows say */
let astray = 0;
/** what has come of a trial, WIDE numbers a step: where he is, how fast, how he turns, how he stands, and the ball */
let tape: number[] = []; const WIDE = 13;
const go = (q: Stage, x: number, z = 0, run = true) => {
  const { S, p, J } = q, b = S.ball; J.mx = x * q.s; J.mz = z * q.s; J.sprint = run; S.step(DT, q.I); q.heard = S.events.splice(0); const his = !!S.people.who(p); if (!his) astray++; if (!his || S.phase !== 'play') q.over = true;
  if (!q.over) tape.push(p.x, p.z, p.vx, p.vz, p.face, p.rub.poise, p.lock, b.x, b.y, b.z, b.vx, b.vy, b.vz);
};
/** seconds until something is true, 9 = never */
const until = (q: Stage, x: number, z: number, is: () => boolean) => { for (let i = 1; i < 400; i++) { go(q, x, z); if (is()) return i * DT; } return 9; };
/** He runs away from a ball that is nobody's, and with the game changing men by itself he would be taken away from him on the way (tools/sprintprobe.ts). So he plays with the setting where only the button does that. Seconds for 5 and 20 metres and until he is on his way back, metres a sharp turn carries him on, steps until an arrow tells */
function legs(m: Man): number[] {
  const a = stage(m), five = until(a, 1, 0, () => a.p.x > 5), twenty = five + until(a, 1, 0, () => a.p.x > 20), v = a.p.vx; go(a, -1); const lag = a.p.vx < v - 0.1 ? 1 : 9, back = DT + until(a, -1, 0, () => a.p.vx < -4);
  const b = stage(m); for (let i = 0; i < 80; i++) go(b, 1); const x = b.p.x; for (let i = 0; i < 60; i++) go(b, 0, 1); return [five, twenty, back, b.p.x - x, lag];
}
/** metres he moves a rival off his line in three quarters of a second of shoulder against shoulder, both of them on the run and side by side */
function shoulder(m: Man, side: Side = 0) {
  const all: number[] = []; for (let seed = 1; seed <= 24; seed++) for (const w of [1, -1]) { const q = stage(m, { side, seed }), { S, s } = q, o = S.ps[(1 - side) * 11 + 9], K = q.I[1 - side]; for (const [c, z] of [[q.p, 0], [o, 0.9 * w]] as const) Object.assign(c, { x: 0, z: z * s, vx: 6 * s, face: (Math.PI / 2) * s, ph: 0.3 }); S.putBall(4 * s, 0.45 * w * s); S.ball.vx = 9 * s; for (let i = 0; i < 45; i++) { K.mx = 0.75 * s; K.mz = -0.66 * w * s; go(q, 0.75, 0.66 * w, false); } all.push(((q.p.z + o.z) / 2) * s * w - 0.45); } return mean(all);
}
/** seconds the ball stays his while he stands with his back to a rival who hunts for it, 4 at the most */
function shield(m: Man, side: Side = 0, n = 160) {
  const all: number[] = []; for (let seed = 1; seed <= n; seed++) { const q = stage(m, { side, seed }), { S, p, s } = q, o = S.ps[(1 - side) * 11 + 9], K = q.I[1 - side]; Object.assign(p, { x: 12 * s, face: (-Math.PI / 2) * s }); Object.assign(o, { x: 13.3 * s, z: seed % 2 ? 0.2 : -0.2, face: (-Math.PI / 2) * s }); S.putBall(11.5 * s, 0); S.gain(p); p.ownT = 1; let i = 0; for (; i < 240 && S.ball.owner === p; i++) { hold(K, 'tackle', true); go(q, 0, 0, false); } all.push(i * DT); } return mean(all);
}
/** a hard ball comes to his feet: how far it gets away from him once he has touched it */
function tame(m: Man, v: number) {
  const q = stage(m, { pal: true }), { S, p, pal } = q, b = S.ball; Object.assign(pal, { x: 20, z: 0 }); S.putBall(12, 0); Object.assign(b, { vx: -v, last: pal, lastTeam: 0, target: p }); S.sinceKick = 0.3; let far = 0, n = 0; for (let i = 0; i < 200 && n < 18; i++) { go(q, 0, 0, false); if (b.owner === p && ++n > 4) far = Math.max(far, hyp(b.x - p.x, b.z - p.z)); } return n ? far : 9;
}
/** the ball is off his boot or his forehead: a third of a second later it is somebody else's. 1 = he has struck it */
const away = (q: Stage, step: (i: number) => void, n = 100) => { let hit = 0; for (let i = 0; i < n && hit < 20; i++) { step(i); if (hit || q.heard.some((e) => e.e === 'kick' && e.p === q.p)) hit++; } return hit ? 1 : 0; };
/** every kind of strike, for nobody in particular: from in front of the goal, out on the wing or at the back, the ball `side` metres to his left */
function strikes(m: Man, kind: KickKind, power: number, side: number, seed: number) {
  const q = stage(m, { seed }), { S, p } = q; Object.assign(p, kind === 'cross' ? { x: 38, z: 14 } : kind === 'clear' ? { x: -30, z: 0 } : { x: 26, z: 4 }); S.putBall(p.x + 0.5, p.z - side); S.gain(p); S.startKick(p, kind, power, 1, 0, null); return away(q, () => go(q, 0, 0, false));
}
/** a high ball comes in from the side and the shot button is down for it (tools/headwhiff.ts), alone or with a rival in front of him */
function header(m: Man, seed: number, rival: boolean) {
  const q = stage(m, { seed, stay: rival ? [17] : [] }), { S, p } = q, b = S.ball, x = 43.3, z = -6.5; Object.assign(p, { x, z, face: 0 }); S.gk(1).x = 49; if (rival) Object.assign(S.ps[17], { x: x + ((seed % 5) - 2) * 0.1, z: z + 0.9, face: 0 });
  S.putBall(x + 0.7, z + 18.5); b.y = 1; b.last = q.help; b.lastTeam = 0; (S as any).launch(x, 1.9, z, 40 * DT); b.target = p; S.sinceKick = 0.4; return away(q, (i) => { hold(q.J, 'shoot', i >= 19 && i < 28); go(q, 0, 0, false); });
}
/** He goes past a rival who knows the trick by now and stays off him. 1 = that one has read it */
function trick(m: Man, seed: number) { const q = stage(m, { stay: [17], seed }), { S, p } = q; Object.assign(p, { vx: 5 }); Object.assign(S.ps[17], { x: 1.3, z: 0, vx: 4, face: -Math.PI / 2 }); S.putBall(0.5, 0); S.gain(p); S.heat[0] = 1.3; const read = S.skill(p, 1, 0) && p.state !== 'trick' ? 1 : 0; for (let i = 0; i < 40; i++) go(q, 1); return read; }

head('2. HERKES AYNI  aynı düğmeler ve aynı tohum, her forma numarası ve her mevki');
{
  const KICKS: [KickKind, number][] = [['pass', 0.5], ['through', 0.7], ['lob', 0.6], ['cross', 0.5], ['shot', 0.7], ['shot', 0.3], ['clear', 0.8], ['chip', 0.5]], seeds = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
  const TRIALS: Record<string, (m: Man) => number[]> = {
    koşu: legs, omuz: (m) => [shoulder(m)], saklama: (m) => [shield(m, 0, 30)], 'sert top': (m) => [12, 14, 16, 18].map((v) => tame(m, v)), vuruş: (m) => KICKS.flatMap(([k, pw]) => [0, 0.35, -0.35].flatMap((side) => seeds(3).map((seed) => strikes(m, k, pw, side, seed)))),
    kafa: (m) => seeds(8).map((seed) => header(m, seed, false)), 'kafa kafaya': (m) => seeds(12).map((seed) => header(m, seed, true)), çalım: (m) => seeds(40).map((seed) => trick(m, seed)),
  };
  /** how far two of them are apart at the most, and in which step they part */ const apart = (a: number[], b: number[]) => { let far = a.length === b.length ? 0 : Infinity, at = -1; for (let i = 0; i < Math.min(a.length, b.length); i++) { const d = a[i] === b[i] ? 0 : Math.abs(a[i] - b[i]); if (d <= 1e-9) continue; if (at < 0) at = Math.floor(i / WIDE); far = Math.max(far, Number.isNaN(d) ? Infinity : d); } return { far, at }; };
  const seen: Record<string, number[]> = {}; let steps = 0, runners = 0; for (const [name, run] of Object.entries(TRIALS)) {
    const was = astray, R = MEN.map((m) => { tape = []; const v = run(m); return { m, v, tape }; }), nine = R[MEN.indexOf(NINE)]; if (name === 'koşu') runners = astray - was; seen[name] = nine.v; steps += R.reduce((n, r) => n + r.tape.length / WIDE, 0);
    const off = R.map((r) => ({ ...apart(r.tape, nine.tape), m: r.m, v: r.v.join() === nine.v.join() })).filter((r) => r.far > 0 || !r.v); check(`${name}: on numara, her mevki, adım adım aynı`, !off.length && nine.tape.length > 0, off.length ? off.slice(0, 4).map((r) => `${who(r.m)} adım ${r.at}, ${r.far.toExponential(1)}`).join('; ') : `${R.length} adam, her birinde ${nine.tape.length / WIDE} adım`);
  }
  const [five, twenty, back, wide, lag] = seen['koşu']; console.log(`  hepsi: 5 m ${f2(five)} s, 20 m ${f2(twenty)} s | geri dönüş ${f2(back)} s, keskin dönüşte açılma ${f2(wide)} m | omuz ${(seen['omuz'][0] >= 0 ? '+' : '') + f2(seen['omuz'][0])} m, saklama ${f2(seen['saklama'][0])} s | sert topta ${f2(mean(seen['sert top']))} m, çalımı okunur ${pct(mean(seen['çalım']))}`);
  check('koşarken kimse el değiştirmez', !runners, `${steps} adımda ${astray} adım başkasında`); check('20 metreye varır, geri döner, komutu geç duymaz', five < twenty && twenty < 5 && back < 2 && lag === 1); check('denemeler boşa değil: her vuruş ve rakipsiz her kafa çıkar, sert top ayakta kalır', seen['vuruş'].every((x) => x === 1) && seen['kafa'].every((x) => x === 1) && mean(seen['sert top']) < 1.1, `${seen['vuruş'].length} vuruş, ${seen['kafa'].length} kafa`);
}

// ------------------------------------------------------------------
/** a strike straight ahead with the ball `side` metres to his left: which foot, how many steps until it is gone, how it leaves. Everybody is right-footed in a match, the other way round is only asked here */
function strike(left: boolean, kind: 'pass' | 'shot', side: number, seed = 1) {
  const { S, p, pal: t, I } = stage(NINE, { pal: true, seed, left }), b = S.ball; Object.assign(t, { x: 30, z: 0 }); Object.assign(p, { x: kind === 'shot' ? 28 : 0 }); S.putBall(p.x + 0.5, -side); S.gain(p); S.startKick(p, kind, 0.7, 1, 0, kind === 'pass' ? t : null); const with_M = p.clip.endsWith('_M');
  for (let i = 1; i < 90; i++) { S.step(DT, I); if (S.events.splice(0).some((e) => e.e === 'kick')) return { left: with_M, n: i, v: hyp(b.vx, b.vz), z: S.reach(50)?.z ?? NaN }; } return { left: with_M, n: 99, v: 0, z: NaN };
}
head('3. BASKIN AYAK  seçer, bekletmez, ötekini cezalandırmaz');
{
  const sides = Array.from({ length: 15 }, (_, i) => (i - 7) * 0.05), at = (kind: 'pass' | 'shot') => sides.map((x) => [strike(false, kind, x), strike(true, kind, x)] as const);
  for (const kind of ['pass', 'shot'] as const) { const a = at(kind), other = sides.filter((_, i) => a[i][0].left !== a[i][1].left), slow = most(a.map(([r, l]) => Math.abs(r.n - l.n))); check(`${kind === 'pass' ? 'pas' : 'şut'}: önündeki topa güçlü ayağıyla, yandakine yakın olanla vurur`, other.length >= 7 && !other.some((x) => Math.abs(x) > FOOT.SHOT + 0.01) && a[0].every((x) => !x.left) && a.at(-1)!.every((x) => x.left), `${other.length} yer ayağa bağlı, en uzağı ${f2(most(other.map(Math.abs)))} m`); check('  hangi ayak olursa olsun aynı çabukluk', slow <= 2 && a.every(([r, l]) => r.n < 45 && l.n < 45), `en çok ${slow} adım fark, vuruş ${Math.min(...a.map((x) => x[0].n))}-${most(a.map((x) => x[0].n))} adımda`); }
  check('sol ve sağ birbirinin aynası', sides.every((x) => foot(true, x, FOOT.SHOT) === !foot(false, -x, FOOT.SHOT) || Math.abs(Math.abs(x) - FOOT.SHOT) < 1e-6));
  // the same ball beside him, once with the strong foot and once with the other: only the foot differs
  const many = (left: boolean) => Array.from({ length: 300 }, (_, i) => strike(left, 'shot', 0.3, i + 1)), s = many(true), w = many(false), wild = off(w.map((x) => x.z).filter(Number.isFinite)) / off(s.map((x) => x.z).filter(Number.isFinite)), soft = mean(w.map((x) => x.v)) / mean(s.map((x) => x.v)); check('ters ayak biraz daha dağınık ve yumuşak, o kadar', s.every((x) => x.left) && w.every((x) => x.left) && wild > 1.02 && wild < 1.25 && soft > 0.95 && soft < 0.995, `dağılım ×${f2(wild)}, hız ×${f2(soft)}`);
}

// ------------------------------------------------------------------
head('4. İKİ TARAF  aynı adam, aynı düğme, aynı sonuç');
{
  /** odd times 7, multiple of 15, see tools/mirror.ts: later by so much everybody thinks in the other one's step */
  const LATER = 105, worst: Record<string, number> = {}; let far = 0, n = 0; const ACTS: [BtnName | '', number][] = [['', 0], ['pass', 12], ['shoot', 30], ['lob', 24], ['change', 2]];
  for (const [man, left] of [[9, false], [9, true], [1, false], [3, false], [8, false], [10, false], [10, true]] as const) for (const [key, steps] of ACTS) {
    const [a, b] = ([0, 1] as const).map((side) => { const q = stage(MEN[man - 1], { side, left, stay: [6, 17], auto: true }), { S, p, s, J } = q, m = S.ps[side * 11 + 6], o = S.ps[(1 - side) * 11 + 6]; S.tick = side ? LATER : 0; /* luck is an angle in a pass, metres on the pitch in a long ball, across and then upwards in a shot */ let asked = 0; S.rng.next = () => 0.5; S.rng.gauss = () => 0.5 * (key === 'lob' ? s : key === 'shoot' && !(asked++ % 2) ? s : 1); Object.assign(p, { x: 20 * s, z: 6 * s }); Object.assign(m, { x: 34 * s, z: 14 * s }); Object.assign(o, { x: 26 * s, z: 2 * s, face: (-Math.PI / 2) * s }); S.putBall(p.x + 0.5 * s, p.z); S.gain(p); const out: number[] = []; let gone = 0; /* a moment after the strike it is over: what follows is somebody else's */ for (let i = 0; i < 70 && gone < 6; i++) { if (key) hold(J, key, i >= 12 && i < 12 + steps); go(q, i > 45 ? -0.4 : 1, i > 45 ? 1 : 0.3); if (key && key !== 'change' && S.ball.last === p && !S.ball.owner && S.sinceKick < 0.2) gone++; out.push(p.x * s, p.z * s, p.vx * s, p.vz * s, S.ball.x * s, S.ball.z * s, S.ball.y); } return out; });
    n++; const d = a.length === b.length ? most(a.map((x, i) => Math.abs(x - b[i]))) : 99; far = Math.max(far, d); if (d > 1e-6) { const k = `${man} numara${left ? ' solak' : ''} ${key || 'koşu'}`; worst[k] = Math.max(worst[k] ?? 0, d); }
  }
  if (far > 1e-6) console.log('  ayrılan:', JSON.stringify(worst));
  check('koşu, pas, şut, orta ve çalım iki tarafta da adım adım aynı', far < 1e-6, `${n} deneme, en çok ${far.toExponential(1)} m`);
  // body to body chance has a word in it, and men move one after the other: the same on average
  const bump = [shoulder(NINE), shoulder(NINE, 1)], keep = [shield(NINE), shield(NINE, 1)]; check('omuz omuza ve top saklarken de', Math.abs(bump[0] - bump[1]) < 0.12 && Math.abs(keep[0] / keep[1] - 1) < 0.25, `omuzda ${bump.map(f2).join(' / ')} m, saklarken ${keep.map(f2).join(' / ')} s`);
}

// ------------------------------------------------------------------
head('5. MAÇLAR  bilgisayar bilgisayara: iki taraf da aynı değerde');
{
  interface Tally { n: number; goals: [number, number]; shots: number; fouls: number; passes: number; ok: number }
  const zero = (): Tally => ({ n: 0, goals: [0, 0], shots: 0, fouls: 0, passes: 0, ok: 0 }), G: any = globalThis, BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');
  /** tools/bot.js at the keyboard of the first side */
  const hands = (S: Sim, I: Input) => { G.window = G; G.__plan = { skill: 0.04 }; G.__game = { S, ctl: {} }; (0, eval)(BOT); return () => { for (const k of BTNS) I[k].pressed = I[k].released = false; G.__game.ctl.bot(I); }; }; let changed = 0;
  const match = (T: Tally, seed: number, o: Partial<Config> = {}) => { const S = new Sim({ half: 110, difficulty: 0.76, seed, human: false, draw: true, ...o }), I = newInput(), press = S.cfg.human ? hands(S, I) : null; S.setPhase('kickoff'); for (let i = 0; i < 60 * 900 && S.phase !== 'full'; i++) { press?.(); S.step(DT, I); S.events.length = 0; if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf(); } const [a, b] = S.score; T.n++; T.goals[0] += a; T.goals[1] += b; T.shots += S.stats.shots[0] + S.stats.shots[1]; T.fouls += S.stats.fouls[0] + S.stats.fouls[1]; T.passes += S.stats.pass[0] + S.stats.pass[1]; T.ok += S.stats.passOk[0] + S.stats.passOk[1]; if (S.ps.some((p) => can(p) !== due(p))) changed++; return S; };
  const per = (T: Tally, x: number) => x / T.n, goals = (T: Tally) => T.goals[0] + T.goals[1], line = (T: Tally) => `${T.n} maç: gol ${f2(per(T, goals(T)))}, şut ${per(T, T.shots).toFixed(1)}, faul ${per(T, T.fouls).toFixed(1)}, pas ${per(T, T.passes).toFixed(1)}, isabet ${pct(T.ok / T.passes)}, birinci taraf gollerin ${pct(T.goals[0] / goals(T))}`;
  const plain = zero(), turns = zero(); for (let k = 0; k < 20 * EACH; k++) { match(plain, 101 + k); match(turns, 101 + k, { style: STYLES }); } console.log(`  hep aynı oyun   ${line(plain)}\n  sırayla oynanan ${line(turns)}`);
  check('maç bir maç: gol, şut ve isabet yerinde', [plain, turns].every((T) => per(T, goals(T)) > 1.5 && per(T, goals(T)) < 5.5 && per(T, T.shots) > 5 && per(T, T.shots) < 15 && T.ok / T.passes > 0.5)); const all = goals(plain) + goals(turns), share = (plain.goals[0] + turns.goals[0]) / all, sway = 1.3 / Math.sqrt(all); check('hangi tarafta olduğu fark etmez', Math.abs(share - 0.5) < sway, `gollerin ${pct(share)}, şans payı ±${pct(sway)}`);
  const random = Math.random, play = (o: Partial<Config>) => { const R = new Rng(300); Math.random = () => R.next(); const S = match(zero(), 77, { style: STYLES, ...o }); Math.random = random; return [S.score, S.rng.s, ...S.ps.map((p) => p.x)].join(); }; check('aynı tohum aynı maç, tuşların başında biri varken de', play({}) === play({}) && play({ human: true }) === play({ human: true })); play({ human: true, difficulty: 0.45 }); play({ human: true, difficulty: 0.95, seats: [0, 0] }); check('kimse maç içinde daha iyi ya da daha kötü olmaz, kolayda ve zorda da', !changed, `${plain.n + turns.n + 6} maç`);
}

// ------------------------------------------------------------------
head('6. GÖRÜNTÜ  omuz, kol ve gövde onun, ayaklar ve top herkesinki');
{
  const W: any = globalThis, V3 = THREE.Vector3, BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones])); let R = new Rng(7); const chance = Math.random; Math.random = () => R.next();
  W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; }; W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
  const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();
  /** seconds, arrows (x = towards the goal), sprint, button */
  type Leg = [number, number, number, boolean?, BtnName?]; const PATH: Leg[] = [[0.5, 0.45, 0], [1.6, 1, 0, true], [0.5, 0, 1, true], [0.6, -1, 0.2], [0.6, 1, 0, true], [0.2, 1, 0, false, 'pass'], [0.9, 1, 0], [0.7, 0, 0]], BOOTS = ['hips', 'thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR'], TOP = ['neck', 'foreL', 'foreR', 'handL', 'handR'];
  interface Film { boots: number[][]; top: number[][]; ball: number[][]; /** at a sprint: trunk forwards, degrees, elbow from the middle of him, m, bent, degrees */ lean: number[]; wide: number[]; bent: number[]; log: string; worn: number[] }
  const film = (squad: Squad, idx: number, on: boolean, seed: number): Film => {
    R = new Rng(seed * 31 + 1); const S = new Sim({ half: 600, difficulty: 0.76, seed: 5, human: true }), p = S.ps[idx], m = S.ps[idx === 7 ? 6 : 7], I = newInput(), F: Film = { boots: [], top: [], ball: [], lean: [], wide: [], bent: [], log: '', worn: [] }; S.setPhase('play'); S.set = null; for (const q of S.ps) if (q.idx && q !== p && q !== m) q.off = true; S.resetPl(p); Object.assign(p, { x: -10, z: 0, face: Math.PI / 2, ph: 0.2 }); Object.assign(m, { x: 24, z: 6 }); S.ctrl = p; S.putBall(-9.4, 0); S.gain(p);
    const A: any = new Actors(S, { ...TEAM, squad }, TEAM), a = A.a[p.id], G: Rig = a.view.rig, at = (n: string) => A.joint(a, G.idx[n], new V3()).toArray() as number[]; if (!on) G.carriage = null; A.sync(true); let t = 0; const log: number[] = [];
    for (const [T, x, z, run, key] of PATH) for (let i = 0; i < T * 60; i++) {
      I.mx = x; I.mz = z; I.sprint = !!run; for (const b of BTNS) hold(I, b, b === key); A.prev(); S.step(DT, I); const hit = S.events.splice(0).some((e) => e.e === 'kick'); A.update(DT, 1, CAM, (t += DT), 900); log.push(p.x, p.z, S.ball.x, S.ball.z); F.boots.push(BOOTS.flatMap(at)); F.top.push(TOP.flatMap(at)); if (hit) { F.ball.push(A.ball.toArray()); F.worn.push(G.worn); }
      if (hyp(p.vx, p.vz) > 7 && !p.clip) { const w = (n: string) => G.wp[G.idx[n]], h = w('hips'), n = w('neck'), arm = (s: string) => { const u = w('fore' + s).clone().sub(w('arm' + s)), v = w('hand' + s).clone().sub(w('fore' + s)); return u.angleTo(v) * DEG; }; F.lean.push(Math.atan2(n.z - h.z, n.y - h.y) * DEG); F.wide.push((Math.abs(w('foreL').x - n.x) + Math.abs(w('foreR').x - n.x)) / 2); F.bent.push((arm('L') + arm('R')) / 2); }
    } F.log = log.join(); return F;
  };
  const gap = (a: number[][], b: number[][]) => most(a.map((x, i) => most(x.map((v, j) => Math.abs(v - b[i][j]))))), Q = SQUADS[0], seen: Partial<Record<Character, { lean: number; wide: number; bent: number }>> = {}; let boots = 0, top = 9, ball = 0, worn = 0, same = true, kicks = 0;
  for (let idx = 1; idx < 11; idx++) { const L: Film[] = []; for (const seed of [1, 2, 3]) { const a = film(Q, idx, true, seed), b = film(Q, idx, false, seed); boots = Math.max(boots, gap(a.boots, b.boots)); top = Math.min(top, gap(a.top, b.top)); if (a.ball.length) { ball = Math.max(ball, gap(a.ball, b.ball)); worn = Math.max(worn, ...a.worn); kicks += a.ball.length; } same &&= a.log === b.log; L.push(a); } const m = (k: 'lean' | 'wide' | 'bent') => mean(L.flatMap((x) => x[k])); seen[Q[idx].as] = { lean: m('lean'), wide: m('wide'), bent: m('bent') }; }
  for (const c of LOOKS) { const s = seen[c]!, i = Q.findIndex((p) => p.as === c); console.log(`  ${NAMES[c].padEnd(12)} ${TEAMS[0].players[i].padEnd(7)} boy ×${Q[i].height.toFixed(3)}, en ×${Q[i].bulk.toFixed(3)} | depar: gövde ${s.lean.toFixed(1)}° önde, dirsek ${(s.wide * 100).toFixed(1)} cm açıkta ve ${s.bent.toFixed(0)}° bükük`); }
  check('kalça, diz, ayak: taşıyış açık ya da kapalı aynı yerde', boots < 0.002, `en çok ${(boots * 100).toFixed(2)} cm`); check('kol ve boyun ise görülür biçimde başka', top > 0.03, `en az ${(top * 100).toFixed(0)} cm`); check('vuruşta ayak ve top aynı, gövde vuruşa bırakılmış', ball < 1e-9 && kicks >= 20 && worn < 0.25, `${kicks} vuruş, taşıyıştan kalan en çok ${pct(worn)}`);
  const logs = new Set(SQUADS.flatMap((q) => [2, 10].map((idx) => `${idx}: ${film(q, idx, true, 1).log}`))); check('maç görüntüden habersiz: taşıyış da kulübün bedenleri de onu değiştirmez', same && logs.size === 2, `${SQUADS.length} kulüp`);
  const s = seen as Record<Character, { lean: number; wide: number; bent: number }>; check('dinamo öne kapanır, oyun kurucu dik koşar', s.engine.lean > s.playmaker.lean + 4, `${s.engine.lean.toFixed(1)}° / ${s.playmaker.lean.toFixed(1)}°`); check('pivotun ve yıldızın dirsekleri açık, kanadınki toplu', Math.min(s.target.wide, s.star.wide) > s.winger.wide + 0.02, [s.target, s.star, s.winger].map((x) => (x.wide * 100).toFixed(0) + ' cm').join(' / ')); check('kanat kolunu kısa tutar, oyun kurucu bırakır', s.winger.bent > s.playmaker.bent + 12, `${s.winger.bent.toFixed(0)}° / ${s.playmaker.bent.toFixed(0)}°`); Math.random = chance;
}

console.log(`\n${bad ? `${bad} SINIR AŞILDI` : 'HEPSİ GEÇTİ'}  (${((Date.now() - T0) / 1000).toFixed(0)} s)`); process.exitCode = bad ? 1 : 0;
