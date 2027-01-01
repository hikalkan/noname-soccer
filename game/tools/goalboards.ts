// node --experimental-transform-types tools/goalboards.ts - gol tekrarında stadyum golü top çizgiyi geçmeden bilir mi: LED'ler, dev ekranların skoru ve yazısı, meşaleler, flaşlar ve tribün; her açıda, iki pencerede, 30, 60 ve 144 karede. Aynı tohumla hep aynı sonuç
// Goller gerçek maçlardan, app.ts'nin saatiyle ve sırasıyla; top, oyunun çizdiği kayıttan okunur. ÖNCE = yazı yalnız gole basılan süre sayacına bakardı
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { damp, hypot, Rng } from '../src/core/math.ts';
import type { Actors as Cast, Clock } from '../src/game/actors.ts';
import { GoalNews } from '../src/game/goalnews.ts';
import { cast, COVER, GREAT, Party, plan, Show, Tape, weight, type Goal, type Strike, type Take } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Input } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';
import { assemble, compile } from './glsl.ts';

const T0 = Date.now(), DT = 1 / 60, G = globalThis as any, GAMES = 12; let dice = new Rng(1), bad = 0; Math.random = () => dice.next();
const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); }, r2 = (x: number) => +x.toFixed(2), least = (a: number[]) => Math.min(...a), most = (a: number[]) => Math.max(...a), text = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
/** all of the ball is over the line; written down here once more, not taken from the game */
const WHOLE = 50 + 0.125;

// ------------------------------------------------------------------ the real Actors with real bones, without skin and canvas, as in tools/cheer.ts, and the real stands, as in tools/supporters.ts
const BONES: any = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(text(`../public/assets/${n}.json`)).bones]));
G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new THREE.Vector3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
{ const pen: any = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 700 }) : () => {}), set: () => true }); G.document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) }; G.window = G; }
registerHooks({
  resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)),
  load: (u, c, next) => {
    if (u === 'stub:view') return { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' };
    if (u.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' }; if (/\/src\/.*\.json$/.test(u)) return { format: 'module', shortCircuit: true, source: 'export default ' + readFileSync(fileURLToPath(u), 'utf8') };
    return u.endsWith('/core/assets.ts') ? { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(u), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') } : next(u, c);
  },
});
const { Actors, blow, pass } = await import('../src/game/actors.ts'), { Fx } = await import('../src/render/fx.ts'), { Crowd } = await import('../src/render/crowd.ts'), { ACT, PERSON } = await import('../src/render/supporters.ts'), { TEAMS } = await import('../src/player/kit.ts');
const TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera(), app = text('../src/app.ts').replaceAll('\r\n', '\n');
/** how long the message of a goal stays on the boards, as app.ts asks for it */
const LED = +app.match(/this\.ledMsg\(T\.big\.goal, tone\(t\), '#ffffff', (\d+)\)/)![1];

/** the big screens of app.ts, its own lines: what is written on them */
const paint = new Function('home', 'away', 'words', `return ({ ${stripTypeScriptTypes('class Q { ' + app.slice(app.indexOf('  screen() {'), app.indexOf('\n  }\n', app.indexOf('  screen() {')) + 4) + ' }', { mode: 'transform' }).replace(/^\s*class Q \{/, '').replace(/\}\s*$/, '')} }).screen;`)({ name: 'EV', kit: {} }, { name: 'KONUK', kit: {} }, () => ({ big: { goal: 'GOL' } }));
const written = (news: GoalNews, S: Pick<Sim, 'score'>, seq: { ev: Goal } | null) => { const L: string[] = []; paint.call({ S, news, seq, bigMsg: seq ? 'goal' : '', w: { overlay: (f: any) => f({ fillRect() {}, fillText: (s: string) => L.push(s) }, 1024, 496) } }); return { score: L.find((s) => / - /.test(s))!, word: L.includes('GOL') }; };

/** Most matches do without bodies, that saves most of the time: every man where the simulation has him, the ball drawn between two steps, recorded and played back like the real one */
class Puppets {
  ball = new THREE.Vector3(); a: { x: number; z: number }[]; total = 0; private was = new THREE.Vector3(); private rec: THREE.Vector3[] = []; private S: Sim; constructor(S: Sim) { this.S = S; this.a = S.ps; }
  prev() { const b = this.S.ball; this.was.set(b.x, b.y, b.z); } sync() { this.prev(); } update(_: number, k: number) { const b = this.S.ball; this.ball.set(b.x, b.y, b.z).lerpVectors(this.was, this.ball.clone(), k); }
  record() { this.rec.push(this.ball.clone()); this.total++; } clearRecord() { this.rec.length = 0; }
  play(back: number) { const f = Math.max(0, this.rec.length - 1 - back * 60), i = Math.floor(f); this.ball.copy(this.rec[i]).lerp(this.rec[Math.min(this.rec.length - 1, i + 1)], f - i); }
}
type Stage = Pick<Cast, 'ball' | 'total' | 'a' | 'prev' | 'sync' | 'update' | 'record' | 'clearRecord' | 'play'>;

// ------------------------------------------------------------------ a goal is shown again
interface Told { e: Goal; big: boolean; strike: Strike; /** seconds since the goal when the picture is covered */ t: number; S: Sim; A: Stage; tape: Tape }
/** one angle: seconds on the screen from the ball in to the news, to nine tenths of the light, to the wipe or the next angle (-1 = the wipe was there first), and until nothing of it is left; the ball that comes back over the line; the light when the wipe begins; the light now, and how often it went down */
interface Seen { n: number; fps: number; pre: number; early: number; was: number; late: number; full: number; stays: number; gone: number; back: number; end: number; lit: number; fell: number; torn: number; left: number }
const SEEN: Seen[] = [];
/** the pictures of a replay one by one, as advance() makes them */
function* reel(q: Told, takes: Take[], fps: number, skip = Infinity) {
  const dt = 1 / fps, show = new Show(q.big, q.e.own), news = new GoalNews(); while (show.step(dt) !== 'tape') news.step(show); show.roll(takes); let led = LED - q.t, board = 1, old = 1, bulbs = 1, cover = Infinity;
  for (let sec = 0; cover > 0; ) {
    sec += dt; if (sec >= skip) show.press('Enter'); if (show.step(dt) === 'end') cover = COVER; cover -= dt; led = Math.max(0, led - dt); const k = show.takes[show.n]; q.A.play((q.A.total - 1 - k.from - show.frame) / 60, CAM, 900);
    const said = news.step(show); board = news.light(board, led > 0, 0, 9, dt); bulbs = news.light(bulbs, false, 0.3, 3, dt); old = damp(old, led > 0 ? 1 : 0, 9, dt); yield { dt, sec, show, news, said, board, bulbs, old, led, wiped: cover < Infinity, in: q.strike.s * q.A.ball.x >= WHOLE - 1e-4 };
  }
}
function watch(q: Told, takes: Take[], fps: number) {
  let a: Seen | null = null, at = 0; for (const p of reel(q, takes, fps)) {
    if (a?.n !== p.show.n) { SEEN.push((a = { n: p.show.n, fps, pre: 0, early: 0, was: 0, late: -1, full: -1, stays: -1, gone: 0, back: 0, end: 0, lit: 0, fell: 0, torn: +(p.said !== 'before' || p.board !== 0), left: 0 })); at = -1; }
    const w = written(p.news, q.S, { ev: q.e }), now = q.S.score.join(' - '), then = q.S.score.map((n, t) => n - +(t === q.e.team)).join(' - '); if (p.in && at < 0) at = p.sec; if (w.score !== (p.news.known ? now : then) || w.word !== p.news.known) a.torn++;
    if (at < 0) { a.pre += p.dt; if (p.news.known || p.board > 0 || p.bulbs > 0.3 || w.word || w.score !== then) a.early++; if (p.old > 0.5) a.was += p.dt; continue; }
    // A strong shot can be back on the pitch before the end of the
    // replay. The board must remember the first crossing in this take.
    if (!p.in) {
      a.back++;
      if (!p.news.known || !w.word || w.score !== now || p.board <= 0) a.torn++;
    }
    if (p.news.known && a.late < 0) a.late = p.sec - at; if (p.board > 0.9 && a.full < 0) a.full = p.sec - at; if (p.board < a.lit) a.fell++; a.lit = p.board; a.gone = p.sec - at; a.left = p.led; if (!p.wiped) { a.stays = p.sec - at; a.end = p.board; }
  }
}

// ------------------------------------------------------------------ the matches of the scripted player, on the clock of app.ts
const BOT = text('./bot.js'), idle = newInput(), goals: Told[] = [], live = { frames: 0, wrong: 0, /** metres the drawn ball still has to go when the live boards light up */ short: [] as number[] }, extra: ((q: Told) => void)[] = [];
function match(g: number, fps: number, bodies: boolean) {
  dice = new Rng(4100 + g); const dt = 1 / fps, foe = 1 + (g % 4), S = new Sim({ half: 80, difficulty: 0.76, seed: 910 + g * 7, human: true, style: STYLES[foe] }, [0.86, [0, 0.8, 0.76, 0.78, 0.76][foe]]), A: Stage = bodies ? new Actors(S, TEAM, TEAM) : (new Puppets(S) as unknown as Stage), I = newInput(), game = (G.__game = { S, ctl: {} as { bot?: (I: Input) => void } }), tape = new Tape(), news = new GoalNews(), nth: Record<number, number> = {}; (0, eval)(BOT);
  let C: Clock = { acc: 0, ts: 1, tsWant: 1, stop: 0, slow: 0, due: 0 }, seq: { e: Goal; big: boolean; strike: Strike; show: Show; party: Party; t: number } | null = null, cover = Infinity, led = 0, board = 0, old = 0, last = '', lit = false; S.setPhase('kickoff'); A.sync(true);
  for (let f = 0; f < fps * 500 && S.phase !== 'full' && !S.so; f++) {
    let sdt = pass(C, dt), n = 0; C.acc += Math.min(sdt, 0.1); while (C.acc >= DT && n < 7) {
      C.acc -= DT; n++; const was = C.stop; A.prev(); if (!seq) game.ctl.bot!(I); seq?.party.step(DT); S.step(DT, seq ? idle : I); for (const b of BTNS) I[b].pressed = I[b].released = false;
      for (const e of S.events) {
        if (e.e === 'kick') { tape.kick(e.p.id); if (e.hot) { C.stop = 0.11; C.slow = 0.42; C.tsWant = 0.32; } else if (e.kind === 'chip' || e.kind === 'bicycle') { C.slow = 0.5; C.tsWant = 0.45; } }
        if (e.e === 'phase' && (e.p === 'kickoff' || (e.p === 'setpiece' && S.set?.kind !== 'throwin'))) { tape.cut(); A.sync(true); }
        if (e.e === 'goal') {
          C.stop = 0.13; C.slow = 1.1; C.tsWant = 0.3; led = LED; lit = false; const s = Math.sign(S.ball.x), hero = e.own ? S.mates(e.team).filter((p) => p.idx).sort((a, b) => hypot(a.x - S.ball.x, a.z - S.ball.z) - hypot(b.x - S.ball.x, b.z - S.ball.z))[0] : e.by; if (!e.own) nth[e.by.id] = (nth[e.by.id] ?? 0) + 1;
          const big = weight(e, S, nth[e.by.id] ?? 0) >= GREAT; seq = { e, big, strike: tape.strike(e, s, S.gk(1 - e.team).id), show: new Show(big, e.own), party: new Party(S, hero, e.team, s, 'roar', ''), t: 0 };
        }
      } S.events.length = 0; sdt -= blow(C, was); if (S.phase === 'half') { if (S.next === 'shootout') return; S.nextHalf(); tape.cut(); A.sync(true); }
    }
    A.update(sdt, C.acc * 60, CAM, f * dt, 900); for (let i = 0; i < n; i++) { A.record(); tape.push(A.ball, A.a); }
    if (seq) { seq.t += dt; const c = seq.show.step(dt); if (c === 'cast') { const k = cast(S, seq.e, last); last = k.key; seq.party.leave(k.p); } if (c === 'tape') cover = COVER; }
    led = Math.max(0, led - dt); if (news.step(seq?.show)) live.wrong++; board = news.light(board, led > 0, 0, 9, dt); old = damp(old, led > 0 ? 1 : 0, 9, dt); live.frames++; if (board !== old || !news.known) live.wrong++; if (seq && !lit && board > 0.01) { lit = true; live.short.push(WHOLE - seq.strike.s * A.ball.x); }
    if ((cover -= dt) > 0 || !seq) continue;
    // the picture is covered: this goal is shown again in every way there is, then the match goes on
    const q: Told = { ...seq, S, A, tape }, dice0 = dice; dice = new Rng(9); goals.push(q); for (const aspect of [16 / 9, 4 / 3]) for (const big of [false, true]) { const T = plan(tape, q.strike, aspect, big); for (const rate of [30, 60, 144]) watch(q, T, rate); } for (const x of extra) x(q); dice = dice0;
    seq = null; cover = Infinity; C = { acc: 0, ts: 1, tsWant: 1, stop: 0, slow: 0, due: 0 }; S.afterGoal((1 - q.e.team) as 0 | 1); S.events.length = 0; A.sync(true); A.clearRecord(); tape.cut();
  }
}

// ---- flares and smoke, by the real effects
const air = { n: 0, early: 0, was: 0, dark: 0, again: 0 };
extra.push((q) => {
  if (air.n >= 8) return; air.n++; const T = plan(q.tape, q.strike, 16 / 9, true), fx = new Fx(new THREE.Scene(), 'high'); let t = 20; const seen = new Set<number>(), alive = () => [fx.smoke, fx.spark].reduce((s, L: any) => { const p = L.a.p0.array, z = L.a.sz.array; for (let i = 0; i < p.length; i += 4) if (t - p[i + 3] >= 0 && t - p[i + 3] <= z[i + 2]) s++; return s; }, 0);
  for (let i = 0; i < 20; i++) fx.flares.push({ x: 60, y: 8, z: i, c: new THREE.Color('#c00'), on: 6 + i * 0.3 }); for (let i = 0; i < q.t * 60; i++) fx.update(DT, (t += DT), CAM); air.was += +(alive() > 50);
  for (const p of reel(q, T, 60)) { if (p.said === 'before') { fx.lit = false; fx.clearAir(); } if (p.said === 'in') fx.lit = true; fx.update(DT, (t += DT), CAM); const n = alive(); if (!p.news.known && n) air.early++; if (p.news.known && n > 20) seen.add(p.show.n); } if (seen.size < T.length) air.dark++; air.again += +(T.length > 1);
});

// ---- the people in the stands: the shader itself says what they do
/** steps after a goal: until it has got round to the last of those 45 m away and has hold of him (1.7 s and a moment, `since` in supporters.ts) */
const ROUND = 120;
/** what a stand makes of a goal: steps until the first of them shows it, -1 = nobody has, and how many do after ROUND */
interface Rise { from: number; share: number }
const crowd = new Crowd(), stands = { n: 0, /** as the replay begins, with the news of the match still up there: how many know of the goal, and how many of those whose side has scored it show it */ was: [] as number[], glad: [] as number[], pre: [] as number[], /** at the end of an angle, and live as many steps `n` after the goal; the same angle held on, and the stand live */ post: [] as { share: number; live: number; n: number; held: Rise; real: Rise }[], torn: 0 }; crowd.build(new THREE.Scene(), TEAMS[0].kit, TEAMS[3].kit, 1);
const mind = compile(assemble('uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform mat3 normalMatrix; uniform vec3 cameraPosition; attribute vec3 position; attribute vec3 normal; attribute vec2 uv;\n' + PERSON.vertex, THREE.ShaderChunk as any, {}), {}, 'vertex'), NAMES = Object.keys(ACT), WILD = ['jump', 'fists', 'scarf', 'head', 'pray', 'throw'];
const folk = (() => { const g = crowd.mesh.geometry as THREE.InstancedBufferGeometry, of = (k: string, i: number) => { const a = g.attributes[k]; return Array.from({ length: a.itemSize }, (_, c) => a.array[i * a.itemSize + c]); }; return Array.from({ length: Math.floor(g.instanceCount / 41) }, (_, i) => ({ p: of('iP', i * 41), a: of('iA', i * 41) })); })();
/** Those near x, z: their club, whether a goal has got hold of them, and whether their hands show it. Whoever has conceded drops his after a few seconds (MIND in supporters.ts) and knows it all the same */
interface Fan { club: number; knows: boolean; wild: boolean }
const share = (L: Fan[], k: 'knows' | 'wild') => L.filter((m) => m[k]).length / L.length;
const near = (x: number, z: number): Fan[] => { for (const k of ['uTime', 'uHome', 'uAway', 'uHold', 'uWave', 'uBrink'] as const) mind.set(k, crowd.u[k].value); mind.set('uBall', crowd.u.uBall.value.toArray()); for (const k of ['uNow', 'uWas'] as const) { const a = [...crowd.u[k].value]; mind.set(k, [a.slice(0, 4), a.slice(4)]); } const f = mind.fn('mind'); return folk.filter((m) => hypot(m.p[0] - x, m.p[2] - z) < 45).map((m) => { mind.set('iP', m.p); mind.set('iA', m.a); const { news, w } = f(), knows = w[0] > 0.5; return { club: +(m.a[2] > 0.5), knows, wild: knows && WILD.includes(NAMES[news[2] < 0.5 ? news[0] : news[1]]) }; }); };
extra.push((q) => {
  if (stands.n >= 4 && stands.glad.length) return; stands.n++; const M = crowd.mood, b = q.S.ball, step = () => { crowd.u.uTime.value += DT; crowd.update(DT, 0.4, 0.35, 0, q.A.ball); }, goal = (steps: number) => { M.calm(); crowd.live(); for (let i = 0; i < 60; i++) step(); M.hear(q.e, q.S); for (let i = 0; i < steps; i++) step(); return near(b.x, b.z); }, T = plan(q.tape, q.strike, 16 / 9, true); crowd.u.uTime.value = 40; const all = goal(q.t * 60), ours = all.filter((m) => m.club === q.e.team); stands.was.push(share(all, 'knows')); if (ours.length) stands.glad.push(share(ours, 'wild')); const heard = [...M.now], ends: [number, number][] = []; let since = 0;
  for (const p of reel(q, T, 60)) { if (p.said === 'before') { if (p.show.n) ends.push([share(near(b.x, b.z), 'wild'), since]); crowd.retell(null, q.S); } if (p.said === 'in') { stands.pre.push(share(near(b.x, b.z), 'knows')); crowd.retell(q.e, q.S); since = 0; } step(); since++; }
  ends.push([share(near(b.x, b.z), 'wild'), since]); crowd.live(); if (crowd.u.uNow.value !== M.now || crowd.u.uWas.value !== M.was || heard.some((v, i) => v !== M.now[i])) stands.torn++;
  // the tape may leave an angle before anybody can have reacted: here each of them is on alone, with nothing cut off, until the news has got round
  const rise = (next: () => void): Rise => { let from = -1; for (let n = 1; n <= ROUND; n++) { next(); if (from < 0 && share(near(b.x, b.z), 'wild') > 0) from = n; } return { from, share: share(near(b.x, b.z), 'wild') }; };
  const held = T.map((k) => { const film = reel(q, [k], 60); crowd.retell(null, q.S); for (let p = film.next().value; p && p.said !== 'in'; p = film.next().value) step(); crowd.retell(q.e, q.S); return rise(() => { step(); film.next(); }); });
  goal(0); const real = rise(step); ends.forEach(([end, n], i) => stands.post.push({ share: end, live: share(goal(n), 'wild'), n, held: held[i], real }));
});

// ---- out of it with a key at any moment, a pause, and no replay at all
const out = { n: 0, wrong: 0, moved: 0 };
extra.push((q) => {
  if (out.n >= 84) return; const T = plan(q.tape, q.strike, 16 / 9, true); for (const skip of [0.05, 0.8, 1.6, 2.4, 3.2, 4.4, 5.2]) { let p: any; for (p of reel(q, T, 60, skip)); const { news } = p as { news: GoalNews }, said = news.step(null), w = written(news, q.S, null); out.n++; if (said !== 'live' || !news.known || news.replay || w.score !== q.S.score.join(' - ') || w.word || news.step(null) !== '') out.wrong++; const on = news.light(0.4, true, 0, 9, DT), off = news.light(0.4, false, 0, 9, DT); if (on !== damp(0.4, 1, 9, DT) || off !== damp(0.4, 0, 9, DT)) out.wrong++; }
  for (const p of reel(q, T, 60)) if (p.news.step(p.show) || p.news.light(p.board, p.led > 0, 0, 9, 0) !== p.board) out.moved++;
});

for (let g = 0; g < GAMES; g++) match(g, [60, 30, 144][g % 3], g < 2);
const two = SEEN.filter((s) => s.n), own = goals.filter((q) => q.e.own).length, sec = (a: number[]) => `${r2(least(a))}-${r2(most(a))} sn`;
console.log(`\n${GAMES} maç, ${goals.length} gol (${own} kendi kalesine, ${goals.filter((q) => q.big).length} özel; sol kale ${goals.filter((q) => q.strike.s < 0).length}), ${SEEN.length} açı`);
console.log('\n1. TOP ÇİZGİYİ GEÇMEDEN');
check('yeterince örnek, iki kale ve ikinci açılar', goals.length > 11 && two.length > SEEN.length * 0.15 && new Set(goals.map((q) => q.strike.s)).size === 2 && new Set(goals.map((q) => q.e.team)).size === 2, `ikinci açı ${two.length}`);
check('hiçbir açıda gol yazısı, erken skor ya da flaş yok', SEEN.every((s) => !s.early), `${SEEN.reduce((a, s) => a + s.early, 0)} kare; golden önce ${sec(SEEN.map((s) => s.pre))}. ÖNCE açıların yüzde ${Math.round((100 * SEEN.filter((s) => s.was > 0.1).length) / SEEN.length)}'inde, en çok ${r2(most(SEEN.map((s) => s.was)))} sn yanıyordu`);
check('açı değişince yazı aynı karede söner, ekran skoru her karede doğru', SEEN.every((s) => !s.torn), `${SEEN.reduce((a, s) => a + s.torn, 0)}`);
console.log('\n2. TOP ÇİZGİYİ GEÇİNCE');
check('haber kendiliğinden ve hemen gelir', SEEN.every((s) => s.late >= 0 && s.late < 0.08), `en geç ${r2(most(SEEN.map((s) => s.late)))} sn sonra`);
// how long an angle goes on after the ball is in is up to highlight.ts, and it is not long: what is asked for here is that the light goes up at once and stays, however much of it there is time for
const glows = (s: Seen) => !s.fell && (s.full >= 0 ? s.full : s.gone) < 0.35, cut = SEEN.filter((s) => s.stays >= 0 && s.end <= 0.9), spent = two.filter((s) => !s.left);
check('yazı 0.35 sn içinde tam yanar, açı bitene dek sönmez', SEEN.every(glows), `en geç ${r2(most(SEEN.map((s) => s.full)))} sn. Perde ${cut.length} açıda (${cut.filter((s) => s.n).length} tanesi ikinci) yazı tam yanmadan başlar, o an en az yüzde ${Math.round(100 * least([1, ...cut.map((s) => s.end)]))}; ${SEEN.filter((s) => s.stays < 0).length} açıda top girmeden başlar; ${SEEN.filter((s) => s.full < 0).length} açıda yazı tam yanamadan her yer örtülür`);
check('sayacı bitmiş olsa da', spent.length > 0 && spent.every(glows), `ikinci açıların ${spent.length}'inde sayaç bitmişti`);
const returns = SEEN.filter((s) => s.back > 0);
check('top sahaya dönse de gol yazısı ve skor korunur', returns.length > 0 && returns.every((s) => !s.torn && !s.fell), `${returns.length} açıda top tekrar çizginin önünde`);
console.log('\n3. MEŞALE VE TRİBÜN');
check('meşale ve dumanı golü bekler, her açıda yeniden yanar', air.n > 4 && !air.early && !air.dark && air.again > 0 && air.was === air.n, `${air.n} gol, ${air.again} tanesi iki açılı; golden önce dumanlı kare ${air.early}`);
const soon = stands.post.filter((s) => s.n < s.real.from), late = (k: 'held' | 'real') => sec(stands.post.map((s) => s[k].from / 60));
check('kale arkası golden önce sakin, golle birlikte canlıdaki hızla kalkar', most(stands.pre) < 0.02 && stands.post.every((s) => (s.share > 0 || soon.includes(s)) && Math.abs(s.share - s.live) < 0.05) && least(stands.was) > 0.5 && stands.glad.length > 0 && least(stands.glad) > 0.5, `golün etkisinde: önce yüzde ${Math.round(100 * most(stands.pre))}, açı sonunda/canlıda o anda ${stands.post.map((s) => `${Math.round(100 * s.share)}/${Math.round(100 * s.live)}`).join(' ')}. ÖNCE tekrar başlarken en az ${Math.round(100 * least(stands.was))}, golü atanın taraftarından en az ${Math.round(100 * least(stands.glad))} coşkuluydu (${stands.glad.length}/${stands.n} golde kale arkasındalar)`);
check('açı ne kadar erken kesilirse kesilsin, sürseydi tribün canlıdaki gecikmeyle coşardı', stands.post.length > 0 && stands.post.every(({ held, real }) => real.from > 0 && Math.abs(held.from - real.from) < 2 && held.share > 0.5 && Math.abs(held.share - real.share) < 0.05), `ilk tepki tekrarda ${late('held')}, canlıda ${late('real')} sonra; ${soon.length} açı ondan önce kesildi${soon.length ? `, golden ${sec(soon.map((s) => s.n / 60))} sonra` : ''}. ${ROUND / 60} sn sonunda sürdürülen açıda/canlıda ${stands.post.map(({ held, real }) => `${Math.round(100 * held.share)}/${Math.round(100 * real.share)}`).join(' ')}`);
check('tekrar bitince tribün kaldığı yerden sürer', !stands.torn);
console.log('\n4. MAÇ VE ÇIKIŞ');
check('canlı oyunda LED eskisiyle birebir aynı', !live.wrong && live.short.length >= goals.length, `${live.frames} kare; canlıda yanmaya başladığında çizilen topun en çok ${Math.max(0, Math.round(100 * most(live.short)))} cm yolu var`);
check('tekrarın her anında geçilince gerçek skora döner', out.n > 50 && !out.wrong, `${out.n} geçiş`); check('duraklatınca hiçbir şey değişmez', !out.moved);
{ const h = new Show(false, false, { replay: false, cinema: true }), n = new GoalNews(); let said = 0; for (let i = 0, c = ''; i < 900 && c !== 'end'; i++) { c = h.step(DT); if (n.step(h)) said++; } check('tekrar kapalıyken stadyum golü hep bilir', !said && n.known && h.stage === 3); }
{ // the wiring of app.ts, which only a browser can run
  const adv = app.slice(app.indexOf('  advance(dt: number) {')), at = (s: string) => adv.indexOf(s), order = ['this.sequence(dt)', 'this.news.step(this.seq?.show)', 'w.crowd.update(', 'uFlashes.value = this.news.light(', 'uEvent.value = this.news.light(', 'w.update(dt)'].map(at); check('app.ts her karede bir kez, çizimden önce sorar', order.every((v, i) => v > 0 && (!i || v > order[i - 1])) && app.split('news.step(').length === 2 && app.split('uEvent.value =').length === 3);
}
console.log(`\n${bad ? bad + ' HATA' : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exitCode = bad ? 1 : 0;
