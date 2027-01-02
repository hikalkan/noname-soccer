// node --experimental-transform-types tools/reel.ts [matches] - the play of the match and the highlights at its end (src/game/reel.ts), without a browser
// 1. whole matches: what is kept really happened, it stays small, and the match does not notice   2. every kind of moment, once for either side, and the rules between them   3. the pictures: the copy against the recording, and what the lens shows in windows of every shape, on the real skeletons   4. the clock at 30, 60 and 144 pictures a second, and what the stadium knows   5. what app.ts makes of it
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { Director } from '../src/game/director.ts';
import { F } from '../src/game/field.ts';
import { GoalNews } from '../src/game/goalnews.ts';
import { Tape } from '../src/game/highlight.ts';
import { APART, BAR, DIM, FEW, LOOK, PLAY, POOL, Reel, Screening, SHOW, type Clip, type Kind, type Source } from '../src/game/reel.ts';
import { Level, Salute } from '../src/game/parade.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Ev, type KickKind } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';
import { words } from '../src/ui/match-words.ts';

const G = globalThis as any, V3 = THREE.Vector3, DT = 1 / 60, MATCHES = +(process.argv[2] ?? 9), T0 = Date.now(), hyp = Math.hypot; let R = new Rng(7), bad = 0, thrown = 0; Math.random = () => { thrown++; return R.next(); };
const read = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8').replaceAll('\r\n', '\n'), BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(read(`../public/assets/${n}.json`)).bones]));
// the real Actors with real bones, as in tools/savecut.ts; only skin and canvas are left out
G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G; G.location = { search: '' };
registerHooks({ resolve: (s, c, next) => (s.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), { until, when } = await import('../src/ui/honour.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera(), BOT = read('./bot.js');
const ok = (name: string, good: boolean, note: unknown = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); }, top = (a: number[]) => Math.max(-99, ...a), low = (a: number[]) => Math.min(99, ...a), mid = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? 0, sec = () => `${((Date.now() - T0) / 1000).toFixed(0)} sn`;
/** a recording that only counts what is copied out of it */
let copies = 0; const BLANK: Source = { take: (from, n) => { copies++; return { from, n, rec: new Float32Array(0), ball: new Float32Array(0) }; } };
const shifts = (e: Ev, S: Pick<Sim, 'set'>) => e.e === 'phase' && (e.p === 'kickoff' || (e.p === 'setpiece' && S.set?.kind !== 'throwin')), id = (c: Clip) => c.hero.team * 11 + c.hero.idx, near = (a: Clip, b: Clip) => a.cut.from < b.cut.from + b.cut.n && b.cut.from < a.cut.from + a.cut.n;

// ---------------------------------------------------------------- 1. whole matches; the bot has its own dice, so a match never depends on who looks on
interface Real { f: number; e: Ev['e']; who: number; score: string; min: number; when: string }
interface Played { end: string; reel: Reel; log: Real[]; most: number; dice: number; copies: number; frames: number }
/** human = somebody at the keys, otherwise the computer plays itself, and that goes on to the last kick of a shoot-out */
const play = (m: number, look: boolean): Played => {
  R = new Rng(12345 + m); const luck = new Rng(777 + m), human = m % 3 < 2, S = new Sim({ half: 110, difficulty: 0.76, seed: 100 + m * 37, human, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), I = newInput(), idle = newInput(), game: any = (G.__game = { S, ctl: {} }), T = new Tape(), reel = new Reel(), log: Real[] = []; (0, eval)(BOT); S.setPhase('kickoff'); let most = 0, dice = 0, scored: 0 | 1 = 0; copies = 0;
  for (let i = 0; i < 60 * 1200 && S.phase !== 'full' && !(human && S.so); i++) {
    if (human) { const own = R; R = luck; game.ctl.bot(I); R = own; } S.step(DT, S.phase === 'play' || S.phase === 'setpiece' || S.phase === 'kickoff' ? I : idle); for (const b of BTNS) I[b].pressed = I[b].released = false;
    if (look) { const was = thrown; reel.step(S, T, BLANK); dice += thrown - was; most = Math.max(most, reel.pool.length); }
    for (const e of S.events) { const p = e.e === 'goal' || e.e === 'miss' || e.e === 'so' ? e.by : e.e === 'save' ? e.gk : e.e === 'block' || e.e === 'kick' || e.e === 'touch' ? e.p : e.e === 'post' ? S.lastShot?.by : null; if (p) log.push({ f: T.total, e: e.e, who: p.id, score: S.score.join('-'), min: Math.max(1, Math.ceil(S.minute)), when: S.so ? '' : S.minute > S.cap ? `${S.cap}+${Math.ceil(S.minute - S.cap)}` : String(Math.max(1, Math.ceil(S.minute))) }); if (e.e === 'goal') scored = e.team; if (shifts(e, S)) T.cut(); } S.events.length = 0;
    T.push(S.ball, [...S.ps, ...S.refs]); if (S.phase === 'goal' && S.phaseT > 2.2) { if (look) reel.flush(T, BLANK); S.afterGoal((1 - scored) as 0 | 1); T.cut(); } else if (S.phase === 'half') S.nextHalf();
  }
  reel.flush(T, BLANK); return { end: JSON.stringify([S.score, S.stats, S.rng.s, S.ball.x, S.ball.z, S.time, S.ps.map((p) => [p.x, p.z, p.face])]), reel, log, most, dice, copies, frames: top(reel.pool.map((c) => c.cut.n)) };
};
{
  const L = Array.from({ length: MATCHES }, (_, m) => play(m, true)), C = L.flatMap((p) => p.reel.pool.map((c) => ({ c, p }))), WHAT: Record<Kind, Ev['e'][]> = { goal: ['goal', 'so'], save: ['save'], post: ['post'], miss: ['miss'], line: ['block', 'kick', 'touch'] }, tally = Object.entries(Object.groupBy(C, ({ c }) => c.kind)).map(([k, l]) => `${l!.length} ${words('tr').reel.kind[k as Kind]}`).join(', ');
  console.log(`1. Gerçek maçlar  ${MATCHES} maç, ${C.length} klip: ${tally}; ${sec()}`); for (const [m, p] of L.entries()) console.log(`       maç ${m}: ${p.reel.show().map((c) => `${c.so ? 'P' : c.min + "'"} ${c.kind} ${c.worth.toFixed(2)}${c === p.reel.best() ? '*' : ''}`).join(', ') || 'gösterilecek an yok'}`);
  const real = ({ c, p }: (typeof C)[number]) => p.log.some((e) => e.f === c.strike.line && WHAT[c.kind].includes(e.e) && e.who === id(c) && e.when === c.when && (c.so || (e.min === c.min && e.score === c.score.join('-'))));
  ok('her klip o karede gerçekten olmuş bir an; kahramanı, dakikası, skoru doğru', C.length > MATCHES && C.every((q) => real(q) || q.c.so), `${C.filter(real).length} / ${C.length}`); ok('iki takımın da kahramanı var', new Set(C.map(({ c }) => c.hero.team)).size === 2, [0, 1].map((t) => C.filter(({ c }) => c.hero.team === t).length).join(' ve '));
  ok('havuz sınırlı', L.every((p) => p.most <= POOL && p.frames <= 54 + 180 + 33), `en çok ${top(L.map((p) => p.most))} klip, en uzunu ${top(L.map((p) => p.frames))} kare; bir maçta en çok ${((top(L.map((p) => p.reel.pool.reduce((a, c) => a + c.cut.n, 0))) * 10032) / 1e6).toFixed(1)} MB, ${top(L.map((p) => p.copies))} kopya`);
  ok('hiçbir pozisyon iki kez yok', L.every(({ reel: { pool } }) => pool.every((a, i) => pool.every((b, j) => i === j || (!near(a, b) && Math.abs(a.strike.line - b.strike.line) > APART))))); ok('yalnız sınırın üstündekiler, en iyisi başta', L.every(({ reel: { pool } }) => pool.every((c, i) => c.worth >= BAR && c.worth <= 1 && (!i || c.worth <= pool[i - 1].worth))));
  const same = Array.from({ length: Math.min(3, MATCHES) }, (_, m) => play(m, false).end === L[m].end); ok('bakan olsun olmasın aynı maç, zar atılmaz', same.every(Boolean) && L.every((p) => !p.dice), `${same.length} maç son konumlara kadar`);
}

// ---------------------------------------------------------------- 2. every kind of moment, played by hand
/** as much of a match as somebody who looks on can see of it. Both sides are mirror images of each other */
class Scene {
  T = new Tape(); R = new Reel(); S: any; private refs = [{ x: 0, z: 30 }, { x: 20, z: 32 }, { x: -20, z: -32 }];
  constructor(o: object = {}) {
    const ps = Array.from({ length: 22 }, (_, id) => ({ id, team: id > 10 ? 1 : 0, idx: id % 11, x: 0, z: ((id % 11) - 5) * 3, save: null as any })), dir = [1, -1]; this.S = { ps, dir, ball: { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, owner: null, shot: null }, events: [], score: [0, 0], minute: 30, period: 1, /* the clock of ledger.ts, in minutes */ get len() { return this.period > 2 ? 15 : 45; }, get time() { return this.minute - [0, 45, 90, 105][this.period - 1]; }, lastMinute: false, so: null, set: null, phase: 'play', now: 0, lastShot: null, goalX: (t: number) => dir[t] * F.HX, gk: (t: number) => ps[t * 11], ...o };
    for (const t of [0, 1]) { ps[t * 11].x = -dir[t] * (F.HX - 6); ps[t * 11].z = 0; }
  }
  /** n steps, with these events at the end of the first; to = the way the ball goes from then on */
  tick(n = 1, events: unknown[] = [], to?: [number, number, number]) { const { S, T } = this, b = S.ball; for (let i = 0; i < n; i++) { b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT; S.now += DT; if (!i) { S.events.push(...events); if (to) [b.vx, b.vy, b.vz] = to; } this.R.step(S, T, BLANK); if (S.events.some((e: Ev) => shifts(e, S))) T.cut(); S.events.length = 0; T.push(b, [...S.ps, ...this.refs]); } return this; }
  /** the nine of side t strikes it `dist` metres out; the ball is on its way until it is `stop` metres from the line */
  shot(t: number, { dist = 14, z = 3.4, v = 24, stop = 1, run = 70, kind = 'shot' as KickKind, pen = false } = {}) {
    const { S } = this, s = S.dir[t], b = S.ball, by = S.ps[t * 11 + 9]; by.x = s * (F.HX - dist); by.z = 0; Object.assign(b, { x: by.x, y: 1, z: 0, vx: 0, vy: 0, vz: 0 }); this.tick(run); S.lastShot = { by, t: S.now }; b.shot = { by, pen, fine: false }; this.tick(1, [{ e: 'kick', kind, p: by, power: 0.8, hot: false, v }], [s * v, 0, (z * v) / dist]); while (s * b.x < F.HX - stop) this.tick(); return { s, by, gk: S.gk(1 - t), b };
  }
  /** and what becomes of it */
  end(e: unknown, to: [number, number, number], rest = 40) { return this.tick(1, [e], to).tick(rest); }
  save(t: number, o: Parameters<Scene['shot']>[1] & { far?: number; caught?: boolean; rest?: number } = {}) { const { s, by, gk, b } = this.shot(t, o), far = o.far ?? 3; gk.x = b.x; gk.z = b.z - 0.8; gk.save = { kind: 'low', side: 1, x: b.x, y: 1, z: b.z, x0: b.x, z0: b.z - far, shot: true, out: o.caught ? 'catch' : 'parry', done: true }; return this.end({ e: 'save', gk, caught: !!o.caught, hot: false, by, kind: 'low' }, o.caught ? [0, 0, 0] : [-s * 5, 0, 9], o.rest); }
  goal(t: number, o: Parameters<Scene['shot']>[1] & { own?: boolean } = {}) { const { s, by } = this.shot(t, { z: 2, ...o, stop: -0.15 }); this.S.score[t]++; return this.end({ e: 'goal', team: t, by: o.own ? this.S.ps[(1 - t) * 11 + 3] : by, own: !!o.own, hot: false, dist: o.dist ?? 14, how: o.kind ?? 'shot', pen: !!o.pen }, [s * 2, 0, 0]); }
  post(t: number, o: Parameters<Scene['shot']>[1] = {}) { const { s } = this.shot(t, { z: 4, stop: 0.1, ...o }); return this.end({ e: 'post', hot: false, bar: false }, [-s * 12, 0, 4]); }
  miss(t: number, o: Parameters<Scene['shot']>[1] & { close?: boolean } = {}) { const { s, by } = this.shot(t, { z: 4.6, ...o, stop: -0.15 }); return this.end({ e: 'miss', by, close: o.close ?? true, pen: false }, [s * 8, 0, 2]); }
  line(t: number, { off = 0.6, on = false, what = 'block' } = {}) { const { s, by, b } = this.shot(t, { z: 2, stop: off }), p = this.S.ps[(1 - t) * 11 + 3]; p.x = b.x; p.z = b.z; return this.end({ e: what, p, by, v: 24, hot: false }, on ? [s * 9, 0, 0] : [-s * 9, 1, 6]); }
}
const one = (f: (q: Scene) => unknown, o?: object) => { const q = new Scene(o); f(q); return q.R.pool; };
console.log(`\n2. Anlar ve kurallar  ${sec()}`);
{
  const KINDS: [string, Kind, (q: Scene, t: number) => unknown, (t: number) => number][] = [
    ['gol', 'goal', (q, t) => q.goal(t), (t) => t * 11 + 9], ['uçarak kurtarış', 'save', (q, t) => q.save(t), (t) => (1 - t) * 11], ['yakından kurtarış', 'save', (q, t) => q.save(t, { dist: 6, far: 0.5 }), (t) => (1 - t) * 11], ['penaltı kurtarışı', 'save', (q, t) => q.save(t, { dist: 11, far: 1, pen: true }), (t) => (1 - t) * 11],
    ['çizgiden çıkarma', 'line', (q, t) => q.line(t), (t) => (1 - t) * 11 + 3], ['direk', 'post', (q, t) => q.post(t), (t) => t * 11 + 9], ['röveşatada az fark', 'miss', (q, t) => q.miss(t, { kind: 'bicycle' }), (t) => t * 11 + 9],
  ];
  for (const [name, kind, f, who] of KINDS) { const [a, b] = [0, 1].map((t) => one((q) => f(q, t))); ok(`${name}: iki tarafta da bir kez, aynı değerde, doğru kahramanla`, a.length === 1 && b.length === 1 && a[0].kind === kind && b[0].kind === kind && Math.abs(a[0].worth - b[0].worth) < 1e-9 && id(a[0]) === who(0) && id(b[0]) === who(1), a[0]?.worth.toFixed(2)); }
  const none: [string, (q: Scene) => unknown][] = [['kucağına gelen top', (q) => q.save(0, { far: 0.3, caught: true })], ['zayıf şut', (q) => q.save(0, { v: 9, far: 0.6 })], ['sıradan aut', (q) => q.miss(0)], ['uzaktan geçen röveşata', (q) => q.miss(0, { kind: 'bicycle', close: false })], ['sahanın içinde blok', (q) => q.line(0, { off: 6 })], ['değen ama yine de giden top', (q) => q.line(0, { on: true })], ['boş geçen dakikalar', (q) => q.tick(400)]], fake = none.filter(([, f]) => one(f).length).map(([n]) => n);
  ok('iyi an yoksa havuz boş, sahte bir şey yok', !fake.length && new Reel().best() === null && !new Reel().show().length, fake.length ? 'gösterilen: ' + fake.join(', ') : none.map(([n]) => n).join(', '));
  ok('0-0: kaleci maçın hareketi olur', (() => { const q = new Scene(); q.save(1); const b = q.R.best(); return !!b && b.kind === 'save' && !b.hero.idx && b.score.join() === '0,0'; })()); const tired = one((q) => q.goal(0), { score: [5, 0], minute: 80 })[0]; ok('farkı büyüten gol havuzda kalır, maçın hareketi olmaz', !!tired && tired.worth < PLAY, tired?.worth.toFixed(2));
  const early = one((q) => q.post(0))[0], end = one((q) => q.post(0), { minute: 90, lastMinute: true })[0], art = one((q) => q.goal(0, { kind: 'bicycle' }))[0]; ok('son dakika ve röveşata daha değerli', end.worth > early.worth + 0.1 && art.worth > one((q) => q.goal(0))[0].worth + 0.2, `direk ${early.worth.toFixed(2)}, son dakikada ${end.worth.toFixed(2)}; röveşata golü ${art.worth.toFixed(2)}`);
  const pool = one((q) => { q.save(0, { rest: 12 }); q.goal(0, { dist: 6, run: 6 }); }); ok('aynı hücumun kurtarışı ve golü: yalnız gol', pool.length === 1 && pool[0].kind === 'goal'); const wood = one((q) => { q.post(0, { v: 16 }); q.save(0, { run: 12 }); }), apart = one((q) => { q.save(0); q.tick(200); q.save(0); }); ok('aynı hücumun iki anından iyisi, ayrı hücumların ikisi de', wood.length === 1 && apart.length === 2, `${wood[0]?.kind} kaldı`);
  const own = one((q) => q.goal(0, { own: true }), { score: [0, 1] })[0]; ok('kendi kalesine gol: atan görünür, attığı kale kendisinin', !!own && own.hero.team === 1 && own.ev!.own && own.strike.s === 1);

  const far = [2.9, 2.2, 3.4, 2.5, 3.1, 2.4, 2.7, 3.3], alone = far.map((f) => one((q) => q.save(0, { far: f }))[0]?.worth ?? 0), many = new Scene(); copies = 0; for (const f of far) { many.save(0, { far: f }); many.tick(200); } const want = alone.filter((w) => w >= BAR).sort((a, b) => b - a).slice(0, POOL);
  ok('çok an varsa en iyi beşi kalır', many.R.pool.length === want.length && many.R.pool.every((c, i) => Math.abs(c.worth - want[i]) < 1e-9), many.R.pool.map((c) => c.worth.toFixed(2)).join(' ')); const L = many.R.show(), order = (l: Clip[]) => l.every((c, i) => !i || c.cut.from > l[i - 1].cut.from);
  ok('özet en çok dört, ayrı ayrı; önce en iyisi, sonra maçın sırası', L.length === SHOW && new Set(L).size === SHOW && L[0] === many.R.best() && order(L.slice(1)) && FEW === 2); many.R.seen = true; ok('maçın hareketi gösterildiyse özet baştan sona maçın sırasında', order(many.R.show()) && many.R.show().length === SHOW);
  const cut = (n: number, kind = 'corner') => { const q = new Scene(); q.save(0, { rest: n }); q.S.set = { kind }; q.tick(1, [{ e: 'phase', p: 'setpiece' }]); q.tick(60); return q.R.pool[0]; }, whole = one((q) => q.save(0))[0].cut.n; ok('duruştan sonra yerler değişince klip orada biter', cut(20).cut.n < whole && cut(20).cut.n >= 30 && !cut(3), `${cut(20).cut.n} / ${whole} kare`); ok('taç atışı kesmez', cut(20, 'throwin').cut.n === whole);
  const shoot = (how: string, last = true) => { const q = new Scene({ so: { end: 1 }, period: 5, minute: 90 }), ok_ = how === 'goal', { s, by, gk } = q.shot(0, { dist: 11, z: 3, pen: true, stop: ok_ ? -0.15 : how === 'wide' ? -1 : 0.6 }), f = q.T.total; if (how === 'save') q.tick(1, [{ e: 'save', gk, caught: false, hot: false, by, kind: 'low' }], [-s * 4, 0, 8]); if (how === 'post') q.tick(1, [{ e: 'post', hot: false, bar: true }], [-s * 9, 0, 1]); if (!ok_) q.tick(18); q.end({ e: 'so', team: 0, by, gk, ok: ok_, how, why: '', fine: false, last }, [0, 0, 0]); return { c: q.R.pool[0], f }; };
  const [g, v, p] = ['goal', 'save', 'post'].map((h) => shoot(h)); ok('seri penaltının son vuruşu: golü atan ya da kurtaran', g.c?.kind === 'goal' && id(g.c) === 9 && !g.c.ev && v.c?.kind === 'save' && id(v.c) === 11 && v.c.strike.line === v.f && p.c?.kind === 'post' && !!p.c.bar && [g, v, p].every((q) => q.c.so)); ok('seride ara vuruşlar ve dışarı giden son vuruş yok', !shoot('save', false).c && !shoot('goal', false).c && !shoot('wide').c);
}

// ---------------------------------------------------------------- 3. the pictures, from shots of either side into a crowded area
const SHAPES: [string, number][] = [['21:9', 21 / 9], ['16:9', 16 / 9], ['4:3', 4 / 3], ['1:1', 1], ['9:16', 9 / 16]], BAND = 0.872 /* what the black bars leave of the height */;
/** a hard shot at one of the corners, on the bodies Actors has drawn */
const crowd = (k: number) => {
  R = new Rng(300 + k); const S = new Sim({ half: 600, difficulty: 0.76, seed: 700 + k, human: false, style: STYLES[2] }, [0.8, 0.8]), t = k % 2, d = S.dir[1 - t], gx = -d * F.HX, g = S.gk(1 - t), by = S.ps[t * 11 + 9], b = S.ball, r = (a: number, b: number) => a + (b - a) * R.next(), dist = r(14, 24), z = r(-10, 10), idle = newInput(); S.setPhase('kickoff'); for (let i = 0; i < 180; i++) S.step(DT, idle); S.events.length = 0; S.setPhase('play'); S.set = null; S.sinceKick = 0.05; for (const p of S.ps) S.resetTo(p);
  for (const p of S.ps) if (p.idx) { const foe = p.team !== t, back = foe && p.idx < 5; p.x = gx + d * (back ? r(6, 13) : p.idx > 7 ? r(8, 20) : r(18, 34)); p.z = back ? (p.idx - 2.5) * 4.5 + r(-1.5, 1.5) : r(-16, 16); p.face = (Math.PI / 2) * (foe ? d : -d); } g.x = gx + d * r(1.4, 3.4); g.z = z * 0.12; g.face = (Math.PI / 2) * d; g.react = 0.1; by.x = gx + d * dist; by.z = z; by.cool = 2; Object.assign(b, { x: by.x - d * 0.5, y: F.BALL, z, vx: 0, vy: 0, vz: 0, last: by, lastTeam: t, owner: null });
  const A: any = new Actors(S, TEAM, TEAM), T = new Tape(), Q = new Reel(); let time = 0; A.sync(true); const shoot = () => { A.update(DT, 1, CAM, (time += DT), 900); A.record(); T.push(A.ball, A.a); }; for (let i = 0; i < 70; i++) { A.prev(); shoot(); }
  (S as any).launch(gx, [0.4, 1.2, 1.9, 2.35][k % 4], r(1.6, 3.7) * (k % 8 < 4 ? 1 : -1), dist / r(22, 29)); b.shot = { by, t: 0, on: false, fine: false, dist, pen: false }; S.lastShot = { by, t: S.now }; S.shotFrom = dist; S.shotHow = 'shot'; S.events.length = 0; S.events.push({ e: 'kick', kind: 'shot', p: by, power: 0.8, hot: false, v: hyp(b.vx, b.vy, b.vz) });
  for (let i = 0; i < 170 && !Q.pool.length; i++) { A.prev(); S.step(DT, idle); Q.step(S, T, A); const over = S.events.some((e) => shifts(e, S)); S.events.length = 0; if (over) break; shoot(); } return { S, A, T, Q, shoot, k };
};
interface View { from: string; shape: string; kind: Kind; ball: number; key: number; hero: number; turn: number; secs: number; deep: number; ms: number }
{
  const views: View[] = [], kinds: Kind[] = []; let gap = 0, late = 0, checked = 0, lost = 0, sides = new Set<number>(); const J = (A: any, i: number, n: string): THREE.Vector3 => A.joint(A.a[i], A.a[i].view.rig.idx[n], new V3()), pose = (A: any) => [0, 5, 9, 11, 16, 20, 24].flatMap((i) => ['hips', 'head', 'handL', 'footR'].flatMap((n) => J(A, i, n).toArray())).concat(A.ball.toArray(), A.ballQ.toArray());
  for (let k = 0; k < 40 && kinds.length < 20; k++) {
    const { S, A, T, Q, shoot } = crowd(k), c = Q.pool[0]; if (!c) continue; kinds.push(c.kind); sides.add(c.hero.team);
    const at = [0, 0.5, c.cut.n * 0.37, c.strike.line - c.cut.from, c.cut.n - 1], was = at.map((f) => { A.play((A.total - 1 - c.cut.from - f) / 60, CAM, 900); return pose(A); }), far = () => top(at.flatMap((f, i) => { A.show(c.cut, f, CAM, 900); return pose(A).map((v, j) => Math.abs(v - was[i][j])); })); gap = Math.max(gap, far()); checked++;
    if (checked === 1) { for (let i = 0; i < 880; i++) { A.prev(); shoot(); } late = far(); lost = +(A.take(c.cut.from, c.cut.n) === null) + +(T.first > c.cut.from); } // 14 s later the ring has been written over
    for (const [shape, aspect] of SHAPES) {
      const q = new Screening([c]), t0 = performance.now(), take = q.load(aspect), ms = performance.now() - t0, cam = new THREE.PerspectiveCamera(40, aspect, 0.1, 300), D = new Director({ cam, post: { setDof() {} }, focusShadows() {} } as never, A), p = new V3(), dir = new V3(), old = new V3(), edge = (x: THREE.Vector3) => { p.copy(x).project(cam); return p.z > 1 ? 9 : Math.max(Math.abs(p.x), Math.abs(p.y) / BAND); }, v: View = { from: `sahne ${k}`, shape, kind: c.kind, ball: 0, key: 0, hero: 9, turn: 0, secs: take.secs, deep: 99, ms }, moment = c.kind === 'save' || c.kind === 'line' ? c.strike.line : c.strike.hit; let n = 0; D.take = take; D.cut('replay');
      for (let t = 0; t < LOOK - DT; t += DT) { q.step(DT); D.frame = q.frame; A.show(c.cut, q.at, cam, 1080); D.update(DT, S, t); const f = take.from + q.frame, x = edge(A.ball); n++; if (x < 1) v.ball++; if (Math.abs(f - c.strike.line) < 5) v.key = Math.max(v.key, x); if (Math.abs(f - moment) < 3) v.hero = Math.min(v.hero, edge(J(A, id(c), 'hips'))); cam.getWorldDirection(dir); if (n > 1) v.turn = Math.max(v.turn, (dir.angleTo(old) * 180) / Math.PI / DT); old.copy(dir); v.deep = Math.min(v.deep, F.HX - c.strike.s * cam.position.x); } v.ball /= n; views.push(v);
    }
  }
  const col = (f: (v: View) => number) => views.map(f), worst = (f: (v: View) => number, s = 1) => { const v = [...views].sort((a, b) => s * (f(b) - f(a)))[0]; return v ? `${f(v).toFixed(2)} (${v.from}, ${v.kind}, ${v.shape})` : ''; };
  console.log(`\n3. Resim  ${kinds.length} gerçek pozisyon (${[...new Set(kinds)].map((k) => `${kinds.filter((x) => x === k).length} ${k}`).join(', ')}), ${SHAPES.map(([s]) => s).join(' ')}; 1 = siyah şeritlerin içindeki resmin kenarı; ${sec()}`); ok('yeterince pozisyon, iki takımın kahramanları', kinds.length >= 10 && sides.size === 2 && new Set(kinds).size > 1);
  ok('klip, kaydın kendisidir: eklemler, top, ara kareler', checked > 0 && gap < 1e-4, `en çok ${(gap * 1000).toFixed(3)} mm`); ok('kayıt üstüne yazılınca da değişmez; oradan artık alınamaz', late < 1e-4 && lost === 2, `en çok ${(late * 1000).toFixed(3)} mm`);
  ok('kritik anda top resimde', top(col((v) => v.key)) < 1, 'en çok ' + worst((v) => v.key)); ok('top neredeyse her karede resimde', low(col((v) => v.ball)) > 0.9, 'en az ' + worst((v) => v.ball, -1)); ok('kahraman kendi anında resimde', col((v) => v.hero).filter((x) => x < 1).length >= views.length * 0.95, 'en kenarda ' + worst((v) => v.hero));
  ok('mercek sahada, dönüşü göz izleyebilir', low(col((v) => v.deep)) > 1.5 && mid(col((v) => v.turn)) < 140 /* the same rail as after a goal, in less time */, `kale çizgisine en az ${low(col((v) => v.deep)).toFixed(1)} m; derece/sn ortanca ${mid(col((v) => v.turn)).toFixed(0)}, en çok ${top(col((v) => v.turn)).toFixed(0)}`); ok('hepsi aynı uzunlukta', col((v) => v.secs).every((s) => Math.abs(s - LOOK) < 1e-3), `${LOOK} sn`); console.log(`       yer seçimi karanlıkta: ortanca ${mid(col((v) => v.ms)).toFixed(0)} ms, en çok ${top(col((v) => v.ms)).toFixed(0)}`);
}

// ---------------------------------------------------------------- 4. the clock, and what the stadium knows
console.log(`\n4. Süre ve haber  ${sec()}`);
{
  const q = new Scene(); q.goal(0); q.tick(200); q.save(1); q.tick(200); q.goal(1, { kind: 'volley' }); const clips = q.R.show().slice(0, 3), HZ = [30, 60, 144], wrong: string[] = [], spans: number[] = [];
  for (const hz of HZ) {
    const N = new Screening(clips), news = new GoalNews(), dt = 1 / hz; N.load(16 / 9); news.film = N; let t = 0, n = 0, dark = 0, sent = 0, met = 0, said: string[] = [], begun = 0, gone = false; const fail = (s: string) => wrong.push(`${hz} Hz, ${n + 1}. klip: ${s}`);
    for (let i = 0; i < hz * 30 && !gone; i++) {
      const what = N.step(dt); t += dt; const c = clips[n]; if (N.struck) sent++; if (N.met) met++; if (what === 'dark') { dark++; if (Math.abs(t - begun - (LOOK - DIM)) > dt + 1e-3) fail('karartma yanlış anda'); }
      if (what === 'next' || what === 'end') { spans.push(t - begun); if (dark !== 1 || sent !== 1 || met !== 1) fail(`karartma ${dark}, vuruş ${sent}, temas ${met}`); if (said.join() !== (c.ev ? 'before,in' : 'before') && !(n && !c.ev && !said.length)) fail(`stadyum: ${said.join()}`); dark = sent = met = 0; said = []; begun = t; if (what === 'end') gone = true; else { n++; if (N.n !== n || N.clip !== clips[n]) fail('sıra'); N.load(16 / 9); } }
      const s = news.step(gone ? (news.film = null) : null); if (s) said.push(s); if (!gone) { const now = clips[N.n], x = now.strike.s * now.tape.ball(N.takes[0].from + N.frame).x; if (news.known && (!now.ev || x < F.HX)) fail('gol topdan önce bilindi'); if (now.ev && news.score(now.score, now.ev.team)[now.ev.team] !== now.score[now.ev.team] - +!news.known) fail('ekran skoru'); }
    } if (!gone || said.at(-1) !== 'live' || !news.known || news.replay) fail('bitince canlıya dönmedi');
  }
  ok('30, 60, 144 Hz: her klip bir kez, bir karartma, bir vuruş, bir temas', clips.length === 3 && !wrong.length, wrong.slice(0, 3).join(' | ')); ok('her biri 3 sn altında', top(spans) < 3 && low(spans) > LOOK - 0.02, `${low(spans).toFixed(2)}–${top(spans).toFixed(2)} sn, dörtlü özet en çok ${(SHOW * top(spans)).toFixed(0)} sn`);
  const N = new Screening(clips); N.load(4 / 3); for (let i = 0; i < 50; i++) N.step(DT); const { frame, sec: s, n } = N; for (let i = 0; i < 99; i++) if (N.step(0)) wrong.push('duraklatma'); ok('duraklatınca kare ve sayaç bekler, ses tekrarlanmaz', N.frame === frame && N.sec === s && N.n === n && !N.struck && !N.met && !wrong.includes('duraklatma')); ok('birkaç saniyelik takılmada da son klipte biter', (() => { const M = new Screening(clips); M.load(1); let ends = 0; for (let i = 0; i < 9; i++) { const w = M.step(5); if (w === 'next') M.load(1); if (w === 'end') { ends++; break; } } return ends === 1 && M.n === clips.length - 1; })());
}

// ---------------------------------------------------------------- 5. app.ts, which only a browser can run
console.log(`\n5. Oyundaki yeri  ${sec()}`);
{
  const app = read('../src/app.ts'), src = read('../src/game/reel.ts'), line = (s: string) => app.split('\n').find((l) => l.includes(s)) ?? '', full = app.slice(app.indexOf('  full() {'), app.indexOf('  champ = false;')), first = +(/if \(cine && !this\.duel\.on\) this\.later\.push\(\{ t: ([\d.]+)/.exec(full)?.[1] ?? NaN), RESULT = +(/!cine \? [\d.]+ : champ \? [\d.]+ : ([\d.]+), f: tell/.exec(full)?.[1] ?? NaN), begins = first + 0.39 + LOOK;
  ok('antrenmanda, çevrimiçi maçta ve tekrar kapalıyken bakan yok', line('this.reel.step(').includes('if (!drill && !this.duel.on && presentation.now.replay) this.reel.step(this.S, this.tape, this.A);') && app.split('this.reel.step(').length === 2); ok('kendiliğinden yalnız sinematik ve tekrar açıkken, şampiyonun töreninde değil', line('this.reel.best(); if (!c) return').includes('if (!on() || this.champ || !presentation.now.replay) return;') && first > 0);
  const shown: number[] = []; for (const [team, won] of [[0, 0], [1, 1], [1, 0], [0, 1], [0, -1], [1, -1]]) for (const seed of [3, 911]) { const S = new Sim({ half: 110, difficulty: 0.76, seed, human: true }, [0.8, 0.8]); S.setPhase('full'); const s = won < 0 ? new Level(S) : new Salute(S, won); s.front(team * 11 + 9); const from = when(team, won); shown.push(Math.min(until(from, s.cuts), RESULT - begins) - from); }
  ok('sonuç eskisi kadar beklenir, maçın oyuncusu yine okunur', RESULT === 8.6 && begins < 4.1 && low(shown) > 1.4, `klip ${(first + 0.39).toFixed(1)}–${begins.toFixed(1)} sn, selam ${(RESULT - begins).toFixed(1)} sn, yazı en az ${low(shown).toFixed(1)} sn`);
  ok('özet son düğme: odak ve varsayılan seçim eskisi gibi', full.includes('>= FEW ? [...buttons, [W.reel.all') && full.indexOf('if (seat >= 0) {') < full.indexOf('this.reel.show()')); ok('her çıkışta temizlenir: sonuç, rövanş, menü', /clean\(\) \{ this\.unreel\(\); this\.leave\(\);/.test(app) && /this\.honour\.off\(\); this\.unreel\(\);/.test(line('let told = false; const tell')) && line('private deal(').includes('this.reel = new Reel()')); ok('geçen tuş panele de basmaz', line('this.film.out = true').includes('return true;') && line('private rolling(').includes('if (f.out) { this.unreel(); f.quit(); }'));
  ok('modül maça yazmaz, zar atmaz, saklamaz', !/Math\.random|\brng\b|\.emit\(|localStorage|document\b/.test(src) && !/\bS\.[\w.[\]]+ ?[-+*]?= /.test(src)); const [a, b] = (['tr', 'en'] as const).map((l) => words(l).reel); ok('iki dilde de her anın adı var', a.play === 'MAÇIN HAREKETİ' && a.all === 'ÖZET' && b.play === 'PLAY OF THE MATCH' && b.all === 'HIGHLIGHTS' && Object.keys(a.kind).join() === Object.keys(b.kind).join() && [...Object.values(a.kind), ...Object.values(b.kind)].every(Boolean));
}
console.log(bad ? `\n${bad} HATA, ${sec()}` : `\nhepsi sınırların içinde, ${sec()}`); process.exitCode = bad ? 1 : 0;
