// node --experimental-transform-types tools/shoulderbeat.ts - out of a shoulder, a stagger or a fall and back into the run, on the real bones: does a boot, a hip or the trunk leap where one movement hands him over to the next.
// Also the two movements the simulation calls a push: the outside of the boot past a man, and two hands in his chest. Each has its own picture, to either side.
// At 30, 60 and 144 pictures a second, with movements that cut each other short, and in real matches. "önce" = what the same scenes gave before the change
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { acted, CLIPS } from '../src/player/clips.ts';
import { Rig } from '../src/player/pose.ts';

type Xyz = [number, number, number];
const W: any = globalThis, V3 = THREE.Vector3, STEP = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot; let dice = new Rng(7), bad = 0, gaps = 0; Math.random = () => dice.next();
const say = (ok: boolean, text: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${text}`); }, head = (text: string) => console.log(`\n${text}`);

// the real Actors with real bones, as in tools/rise.ts; only the shaders and the canvas are left out
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera(), NONE = newInput();

// ---------------------------------------------------------------- the scenes
const JOINTS = ['hips', 'neck', 'footL', 'footR', 'handL', 'handR'];
/** one picture: what he does, his joints and where he is on the pitch, m, how fast he goes there, m/s, the way he faces, and what his skeleton plays */
interface Pic { t: number; at: number; tag: string; J: Record<string, Xyz>; x: number; z: number; vx: number; vz: number; f: number; full: string; upper: string; ball: Xyz }
interface Scene { v: number; ph: number; who: number; /** what happens in which step */ at: Record<number, (s: Sim, p: Pl, o: Pl) => void>; /** the way he wants to go from step n on */ way?: (n: number) => [number, number]; end?: number }
const shoot = (A: any, p: Pl, t: number): Pic => { const a = A.a[p.id], v = new V3(); return { t, at: p.t, tag: `${p.state}:${p.clip}`, J: Object.fromEntries(JOINTS.map((n) => [n, A.joint(a, a.view.rig.idx[n], v).toArray()])), x: a.x, z: a.z, vx: p.vx, vz: p.vz, f: a.f, full: a.clip, upper: a.upW > 0.5 ? a.upClip.name : '', ball: [A.ball.x, A.ball.y, A.ball.z] }; };
function film(c: Scene, fps: number): Pic[] {
  dice = new Rng(40 + c.who); const s = new Sim({ half: 600, difficulty: 0.76, seed: 7, human: false }, [0.8, 0.8]), p = s.ps[c.who], o = s.ps[18], K = s.clinch, guide = K.guide.bind(K); s.setPhase('play'); s.set = null; s.dir = [1, -1];
  for (const q of s.ps) { s.resetPl(q); q.off = q !== p && q !== o; } Object.assign(p, { x: -10, z: 0, vx: c.v, vz: 0, face: Math.PI / 2, think: 9, ph: c.ph, speed: 1 }); Object.assign(o, { x: -10, z: 12, vx: c.v, vz: 0, face: Math.PI / 2, think: 9, speed: 1 }); s.putBall(20, 20); s.sinceKick = 2; s.rules.contact = () => {}; K.charge = () => false; s.tackle = s.slide = () => {}; s.startKick = () => {};
  let n = 0, acc = 0; K.guide = (dt) => { const [x, z] = c.way?.(n) ?? [c.v ? 1 : 0, 0]; for (const q of [p, o]) { q.wx = x; q.wz = z; q.run = true; q.shuffle = false; } guide(dt); };
  const A: any = new Actors(s, TEAM, TEAM), out: Pic[] = [], dt = 1 / fps; A.sync(true);
  for (let i = 0; n < (c.end ?? 200); i++) { acc += dt * 60; while (acc >= 1 - 1e-6) { acc -= 1; A.prev(); c.at[n]?.(s, p, o); s.step(STEP, NONE); s.events.length = 0; n++; } acc = Math.max(0, acc); A.update(dt, fps > 60 ? acc : 1, CAM, i * dt, 900); out.push(shoot(A, p, i * dt)); }
  return out;
}
const set = (state: any, clip: string, lock = 0) => (s: Sim, p: Pl) => { s.setState(p, state, clip); p.lock = lock; }, free = (s: Sim, p: Pl) => s.setState(p, 'move', ''), PH = [0.05, 0.3, 0.55, 0.8], other = (M: string) => (M ? '' : '_M');

// ---------------------------------------------------------------- what is measured
/** the worst of it, and when that was */
interface Worst { x: number; say: string }
type Leaps = Record<'hip' | 'rise' | 'boot' | 'pace' | 'trunk', Worst>;
const none = (): Leaps => ({ hip: { x: 0, say: '' }, rise: { x: 0, say: '' }, boot: { x: 0, say: '' }, pace: { x: 0, say: '' }, trunk: { x: 0, say: '' } });
/** From picture `from` on, for `sec` seconds, seen from his own body: steps in the speed of hips and boots from one picture to the next, m/s; how fast his hips go up or down, a boot goes and his trunk tilts, m/s and degrees a second */
function leaps(P: Pic[], fps: number, from: number, sec: number, name: string, W: Leaps) {
  const put = (k: keyof Leaps, x: number, i: number) => { if (!(x <= W[k].x)) W[k] = { x, say: `${name}, ${(P[i].t - P[from].t).toFixed(2)}. sn` }; }, own = (q: Pic, n: string): Xyz => [q.J[n][0] - q.x, q.J[n][1], q.J[n][2] - q.z], vel = (a: Pic, b: Pic, n: string) => own(b, n).map((x, k) => (x - own(a, n)[k]) * fps) as Xyz, tilt = ({ J: { hips, neck } }: Pic) => DEG * Math.acos((neck[1] - hips[1]) / hyp(neck[0] - hips[0], neck[1] - hips[1], neck[2] - hips[2]));
  for (let i = Math.max(2, from); i < P.length && P[i].t - P[from].t < sec; i++) {
    const [a, b, c] = [P[i - 2], P[i - 1], P[i]], step = (n: string) => { const u = vel(a, b, n), w = vel(b, c, n); return hyp(w[0] - u[0], w[1] - u[1], w[2] - u[2]); };
    put('hip', step('hips'), i); put('rise', Math.abs(vel(b, c, 'hips')[1]), i); put('trunk', Math.abs(tilt(c) - tilt(b)) * fps, i); for (const f of ['footL', 'footR']) { put('boot', step(f), i); put('pace', hyp(...vel(b, c, f)), i); }
  }
}
const UNIT: Record<keyof Leaps, string> = { hip: 'm/s kalça hızı tek karede değişiyor', rise: 'm/s kalça inip çıkıyor', boot: 'm/s ayak hızı tek karede değişiyor', pace: 'm/s ayak gidiyor', trunk: '°/s gövde eğiliyor' };
const judge = (name: string, W: Leaps, most: Partial<Record<keyof Leaps, number>>, was: Partial<Record<keyof Leaps, string>> = {}, /** over the limit and not mended yet, so much today: it is told every time, and an error as soon as it gets worse */ open: Partial<Record<keyof Leaps, number>> = {}) => {
  for (const k of Object.keys(most) as (keyof Leaps)[]) { const text = `${name}: ${W[k].x.toFixed(k === 'trunk' ? 0 : 1)} ${UNIT[k]}, sınır ${most[k]}${was[k] ? `, önce ${was[k]}` : ''}  (${W[k].say})`; if (W[k].x > most[k]! && W[k].x <= (open[k] ?? 0)) { gaps++; console.log(`  AÇIK ${text}`); } else say(W[k].x <= most[k]!, text); }
};

/** the same for a man who sets off from where he stands: what a start looks like when nothing has happened to him before */
const standing = (fps: number) => { const W = none(); for (const [k, ph] of PH.entries()) for (const way of [1, -1]) leaps(film({ v: 0, ph, who: 6 + k, at: {}, way: (n) => [n < 30 ? 0 : way, 0], end: 70 }, fps), fps, Math.round(fps / 2), 0.4, 'ayakta', W); return W; };

// ----------------------------------------------------------------
head('1. İKİ AYRI İTİŞ  (ayağın dışıyla yana atma, iki elle göğse)');
{
  const names = [...readFileSync(new URL('../src/player/clips.ts', import.meta.url), 'utf8').matchAll(/\bclip\('(\w+)'/g)].map((m) => m[1]), twice = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))], ours = twice.filter((n) => n === 'push' || n === 'shove' || /^(barge|stumble|trip|fall|tumble|rise|pain)/.test(n));
  say(!ours.length, `itiş, çarpışma ve düşme kliplerinde her ad bir kez  (${names.length} klip)`); const rest = twice.filter((n) => !ours.includes(n)); if (rest.length) console.log(`  bilgi: bu testin alanı dışında iki kez tanımlı: ${rest.join(', ')}`);
  say(['push', 'push_M'].every((n) => !CLIPS[n].up && CLIPS[n].hit > 0) && ['push', 'push_M'].every((n) => CLIPS[acted(n)].up === 2 && acted(n) === n.replace('push', 'shove')), 'çalım bütün bedeni, iki el yalnız gövdeyi oynatıyor, aynalıları da'); say(['shoved', 'gk_push', 'g_point', ''].every((n) => acted(n) === n), 'başka hiçbir hareketin adı değişmiyor');

  /** He runs at a man who comes to meet him and pushes it past him: `side` = 1 a right-footed man, -1 the same scene in the mirror */
  const trick = (side: number, ph: number, fps: number) => film({ v: 7.5, ph, who: 9, at: { 6: (s, p, o) => { p.left = side < 0; Object.assign(o, { x: p.x + 4.6, z: 0.4 * side, vx: -3.5, vz: 0, face: -Math.PI / 2 }); s.putBall(p.x + 0.6, 0); s.gain(p); p.ownT = 1; }, 12: (s, p) => { for (let i = 0; i < 200 && p.trick !== 'push'; i++) { free(s, p); p.trickCd = 0; s.skill(p, 1, 0); } } }, end: 60 }, fps);
  for (const fps of [30, 60, 144]) {
    const seen = new Set<string>(), far: number[] = []; let wrong = 0, n = 0;
    for (const side of [1, -1]) for (const ph of PH) { const L = trick(side, ph, fps).filter((q) => q.tag.startsWith('trick:push')); n += +!!L.length; const near = Math.min(...L.filter((q) => q.at > 0.05 && q.at < 0.14).map((q) => hyp(...q.J[q.tag.endsWith('_M') ? 'footL' : 'footR'].map((x, k) => x - q.ball[k]) as Xyz))); far.push(near); for (const q of L) { seen.add(q.full); if (`trick:${q.full}` !== q.tag || q.upper) wrong++; } }
    say(n === 8 && !wrong && seen.size === 2, `${fps} fps: çalımda kendi hareketi görünüyor, iki yana da  (${n} film, ${[...seen].join(' ve ')}, ${wrong} yanlış kare)`); const gap = `bilek ile top arası en çok ${Math.max(...far).toFixed(2)} m`; if (fps < 60) console.log(`  bilgi: ${fps} fps, ${gap}; vuruş anı iki karenin arasında kalıyor`); else say(Math.max(...far) < 0.32, `${fps} fps: topa doğru ayak değiyor, ${gap}, sınır 0.32`);
  }
  /** how far his hands are in front of him and to his left */
  const palms = (q: Pic) => ['handL', 'handR'].map((n) => { const x = q.J[n][0] - q.x, z = q.J[n][2] - q.z; return [x * Math.sin(q.f) + z * Math.cos(q.f), x * Math.cos(q.f) - z * Math.sin(q.f)]; });
  for (const M of ['', '_M']) { const L = film({ v: 0, ph: 0.3, who: 8, at: { 30: set('emote', 'push' + M) }, end: 75 }, 60).filter((q) => q.tag.startsWith('emote')), H = L.map(palms), out = Math.max(...H.map(([l, r]) => Math.min(l[0], r[0]))), odd = Math.max(...H.slice(10, 30).map(([l, r]) => Math.abs(l[0] - r[0]))); say(L.every((q) => q.tag === 'emote:push' + M && !q.full) && L.at(-1)!.upper === 'shove' + M && out > 0.45, `iki elle itiş${M ? ', aynalı' : ''}: iki avuç birden ${out.toFixed(2)} m öne uzanıyor, araları en çok ${odd.toFixed(2)} m, bacaklar yerde`); }
}

// ----------------------------------------------------------------
head('2. YERDEN KALKIP KOŞMAK  (kalkışın son karesinden sonraki 0.4 sn)');
{
  const DOWN: [string, (v: number, ph: number, who: number, M: string) => Scene][] = [...['fall', 'fallside', 'fallback', 'tumble'].map((n): any => [n, (v: number, ph: number, who: number, M: string) => ({ v, ph, who, at: { 30: set('down', n + M, n === 'tumble' ? 1.36 : 1.6) } })]), ['acı, sonra kalkış', (v, ph, who, M) => ({ v, ph, who, at: { 30: (s, p) => { set('down', 'fallside' + M, 1.6)(s, p); p.hurt = 0.9; } }, end: 260 })], ['kayıp geri dönüş', (v, ph, who) => ({ v, ph, who, at: { 30: (s, p) => Sim.prototype.slide.call(s, p) }, way: (n) => [n > 40 ? -1 : 1, 0] })]];
  const WAS: Record<number, Partial<Record<keyof Leaps, string>>> = { 30: {}, 60: { hip: '1.1', rise: '0.9', boot: '10.3' }, 144: { hip: '2.3', rise: '2.9', boot: '11.4' } };
  for (const fps of [30, 60, 144]) { const all = none(), back = none(), start = standing(fps); let n = 0; console.log(`  bilgi: ${fps} fps, ayakta dururken koşmaya başlayan: kalça ${start.hip.x.toFixed(1)}, ayak ${start.boot.x.toFixed(1)} m/s`); for (const [name, make] of DOWN) for (const v of [3, 8]) for (const [k, ph] of PH.entries()) for (const M of ['', '_M']) { const P = film(make(v, ph, 6 + k, M), fps), i = P.findIndex((q, j) => j > 0 && q.tag === 'move:' && /^(down|slide)/.test(P[j - 1].tag)); if (i < 0) continue; n++; leaps(P, fps, i, 0.4, `${name}${M} ${v} m/s faz ${ph}`, name.startsWith('kayıp') ? back : all); } say(n === DOWN.length * 16, `${fps} fps: ${n} filmin hepsinde kalkıp koşuyor`); judge(`${fps} fps`, all, { hip: 0.9, rise: 0.85, boot: fps < 60 ? +start.boot.x.toFixed(1) /* a whole step of the run is only a few pictures long there */ : 9.5 }, WAS[fps]); judge(`${fps} fps, kayıp geri dönüş`, back, { hip: 1.6, trunk: 400 }); }
}

// ----------------------------------------------------------------
head('3. BİRBİRİNİ KESEN VE ERKEN BİTEN HAREKETLER');
{
  /** each of the movements with nothing to cut it short: another one on top may not make him leap by more than a little of that */
  const ALONE: [string, string, number][] = [['charge', 'barge', 0], ['down', 'stumble_side', 0.55], ['down', 'trip', 0.7], ['down', 'stumble', 0.5]];
  const CHAIN: [string, (v: number, ph: number, who: number, M: string) => Scene, number[]][] = [
    ['omuz, sonra yana sendeleme', (v, ph, who, M) => ({ v, ph, who, at: { 30: set('charge', 'barge' + M), 38: set('down', 'stumble_side' + other(M), 0.6) } }), [5, 8]],
    ['iki omuz arka arkaya, ters yana', (v, ph, who, M) => ({ v, ph, who, at: { 30: set('charge', 'barge' + M), 40: set('charge', 'barge' + other(M)) } }), [5, 8]],
    ['omuz yarıda kesiliyor', (v, ph, who, M) => ({ v, ph, who, at: { 30: set('charge', 'barge' + M), 37: free } }), [5, 8]],
    ['sendeleme yarıda kesiliyor', (v, ph, who, M) => ({ v, ph, who, at: { 30: set('down', 'stumble_side' + M, 0.55), 41: free } }), [3, 8]],
    ['çelme, sonra sendeleme', (v, ph, who, M) => ({ v, ph, who, at: { 30: set('down', 'trip' + M, 0.7), 40: set('down', 'stumble', 0.5) } }), [5, 8]],
  ];
  for (const fps of [30, 60, 144]) { const run = none(), cut = none(); for (const [name, make, V] of CHAIN) for (const v of V) for (const [k, ph] of PH.entries()) { if (name === CHAIN[0][0]) for (const more of [0, 1 / 12, 1 / 6]) /* all round the stride */ for (const M of ['', '_M']) for (const [state, clip, lock] of ALONE) leaps(film({ v, ph: ph + more, who: 6 + k, at: { 30: set(state, clip + M, lock) }, end: 130 }, fps), fps, Math.round(fps * 0.49), 1.6, clip, run); for (const M of ['', '_M']) leaps(film(make(v, ph, 6 + k, M), fps), fps, Math.round(fps * 0.49), 1.6, `${name}${M} ${v} m/s faz ${ph}`, cut); } const f = (k: keyof Leaps, m: number) => +(run[k].x * m).toFixed(1); judge(`${fps} fps`, cut, { hip: 1.6, trunk: f('trunk', 1.15), boot: f('boot', 1.15), pace: f('pace', 1.15) }, {}, fps < 60 ? { boot: 17.7, pace: 18.7 } : fps > 60 ? { pace: 16.6 } : {}); }      // open: a boot that comes down at the end of a shoulder, or leaves the turf in the middle of it, is there in a single picture
}

// ----------------------------------------------------------------
head('4. GERÇEK MAÇLAR  (bilgisayar bilgisayara karşı, 22 iskelet)');
{
  const sum = (s: Sim) => [s.ball.x, s.ball.y, s.ball.z, s.rng.s, ...s.score, ...s.ps.flatMap((p) => [p.x, p.z, p.vx, p.vz])].join();
  /** a match with as many pictures a second, or without any */
  const match = (seed: number, fps: number) => {
    dice = new Rng(seed); const s = new Sim({ half: 45, difficulty: 0.76, seed, human: false }, [0.8, 0.8]), A: any = fps ? new Actors(s, TEAM, TEAM) : null, L: Pic[][] = s.ps.map(() => []), W = none(), count: Record<string, number> = {}; let lost = 0, acc = 0, shown = 0; s.setPhase('kickoff'); A?.sync(true);
    for (let n = 0; n < 60 * 90 && s.phase !== 'full' && !s.so; n++) {
      A?.prev(); s.step(STEP, NONE); s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); if (!A) continue;
      for (acc += fps / 60; acc >= 1 - 1e-6; acc -= 1) { A.update(1 / fps, fps > 60 ? Math.min(1, 1 - (acc - 1) / (fps / 60)) : 1, CAM, shown++ / fps, 900); for (const p of s.ps) if (!p.off && p.idx) { const q = shoot(A, p, shown / fps); if (!Object.values(q.J).flat().every(Number.isFinite)) lost++; L[p.id].push(q); } }
    }
    for (const P of L) for (let i = 2; i < P.length; i++) { const was = P[i - 1].tag, up = /^down:(fall|tumble|rise)/.test(was); if (P[i].tag !== 'move:' || !/^(down|charge)/.test(was)) continue; const kind = up ? 'kalkış' : was.startsWith('down') ? 'sendeleme' : 'omuz'; count[kind] = (count[kind] ?? 0) + 1; const off = (k: number) => hyp(P[k].vx, P[k].vz) >= hyp(P[k - 1].vx, P[k - 1].vz) - 0.05 && hyp(P[k].vx - P[k - 1].vx, P[k].vz - P[k - 1].vz) < 1 /* else somebody runs into him, or he wants to go somewhere else and brakes: that is another movement */; let end = i; while (end < P.length && P[end].tag === 'move:' && P[end].t - P[i].t < 0.4 && off(end)) end++; if (up) leaps(P, fps, i, P[end - 1].t - P[i].t, `${s.ps[L.indexOf(P)].id}. oyuncu, ${P[i].t.toFixed(1)}. sn`, W); }
    return { sum: sum(s), W, count, lost };
  };
  const total: Record<number, Leaps> = { 60: none(), 144: none(), 30: none() }; let same = 0, n = 0, lost = 0; const seen: Record<string, number> = {};
  for (const [seed, fps] of [[501, 60], [502, 60], [503, 60], [501, 144], [502, 30]]) { const m = match(seed, fps), bare = match(seed, 0); n++; if (m.sum === bare.sum) same++; lost += m.lost; for (const [k, v] of Object.entries(m.count)) seen[k] = (seen[k] ?? 0) + v; for (const k of Object.keys(UNIT) as (keyof Leaps)[]) if (m.W[k].x > total[fps][k].x) total[fps][k] = { x: m.W[k].x, say: `maç ${seed}, ${m.W[k].say}` }; }
  say(same === n, `görüntü maçı değiştirmiyor: iskeletli ve iskeletsiz aynı sonuç  (${same}/${n})`); say(!lost, `her eklem her karede yerinde  (${lost} bozuk kare)`); say((seen['kalkış'] ?? 0) > 3, `maçlarda görülen geçişler: ${Object.entries(seen).map(([k, v]) => `${v} ${k}`).join(', ')}`);
  // here "önce" = before hips and boots stopped going round with a man who turns as he gets up
  for (const fps of [30, 60, 144]) if (total[fps].hip.x) judge(`${fps} fps, kalkıştan sonra`, total[fps], { hip: 2.5, rise: 1.4, boot: 11 }, fps === 60 ? { hip: '5.0', boot: '14.6' } : fps > 60 ? { hip: '12.5', boot: '13.8' } : {});
}
console.log(`\n${bad ? `${bad} HATA` : 'HATA YOK'}${gaps ? `, ${gaps} AÇIK KUSUR` : ''}`); process.exitCode = bad ? 1 : 0;
