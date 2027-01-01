// node --experimental-transform-types tools/rise.ts [phases of the stride per scene] - from the turf back into the run, on the real bones and the real skin: a shoulder, a sliding tackle and the man it brings down, real duels of the simulation
// What carries him while he gets up (palm, knee, boot), do they slide or sink in, does anything leap from one picture to the next, does he run before a boot is down, does he fall the way he was pushed, and does everybody get up the same way.
// Nothing of the simulation is judged here: how often a lost ball comes straight back is only told
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { CLIPS, fallen, sampleClip } from '../src/player/clips.ts';
import { newPose, Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, started = Date.now(), STEPS = +(process.argv[2] ?? 1); let R = new Rng(7), bad = 0; Math.random = () => R.next();
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8'))]));
// the real Actors with real bones, as in tools/brace.ts; only the shaders and the canvas are left out
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player'].bones), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

// ---------------------------------------------------------------- his skin: how low each part of it is
const BIN = readFileSync(new URL('../public/assets/player.bin', import.meta.url)), M = PACK.player, buf = BIN.buffer.slice(BIN.byteOffset, BIN.byteOffset + BIN.length) as ArrayBuffer, BONE: string[] = M.bones.map((b: any) => b.n), REST = M.bones.map((b: any) => b.j as [number, number, number]);
const at = (n: string) => M['lod0.' + n], POS = new Float32Array(buf, at('position').o, at('position').n * 3), SI = new Uint8Array(buf, at('skinIndex').o, at('skinIndex').n * 4), SW = new Uint8Array(buf, at('skinWeight').o, at('skinWeight').n * 4), N = POS.length / 3;
const PARTS = ['palmL', 'palmR', 'kneeL', 'kneeR', 'bootL', 'bootR', 'leg', 'hip', 'chest', 'arm', 'head'] as const; type Part = (typeof PARTS)[number];
/** the point of the skin and the bone most of it hangs on. A knee is the upper third of a shin and the lower end of a thigh */
const OF = Array.from({ length: N }, (_, i): Part => { let k = 0; for (let j = 1; j < 4; j++) if (SW[i * 4 + j] > SW[i * 4 + k]) k = j; const n = BONE[SI[i * 4 + k]], s = n.at(-1) as 'L' | 'R', y = POS[i * 3 + 1]; return /^hand/.test(n) ? `palm${s}` : /^(foot|toe)/.test(n) ? `boot${s}` : /^(shin|thigh)/.test(n) && y > 0.38 && y < 0.62 ? `knee${s}` : /^(head|neck)/.test(n) ? 'head' : /^(shin|thigh)/.test(n) ? 'leg' : /^(arm|fore)/.test(n) ? 'arm' : /^(hips|spine)/.test(n) ? 'hip' : 'chest'; });
const ROW = new Float64Array(BONE.length * 4), _m = new THREE.Matrix4();
/** the lowest point of every part, m over the turf */
function lows(a: any): Record<Part, number> {
  const G: Rig = a.view.rig, sy = a.view.root.scale.y, o = Object.fromEntries(PARTS.map((p) => [p, 9])) as Record<Part, number>;
  BONE.forEach((_, b) => { const e = _m.makeRotationFromQuaternion(G.wq[b]).elements, r = REST[b]; ROW[b * 4] = e[1]; ROW[b * 4 + 1] = e[5]; ROW[b * 4 + 2] = e[9]; ROW[b * 4 + 3] = G.wp[b].y - e[1] * r[0] - e[5] * r[1] - e[9] * r[2]; });
  for (let i = 0; i < N; i++) { let y = 0; for (let k = 0; k < 4; k++) { const w = SW[i * 4 + k]; if (w) { const b = SI[i * 4 + k] * 4; y += (w / 255) * (ROW[b] * POS[i * 3] + ROW[b + 1] * POS[i * 3 + 1] + ROW[b + 2] * POS[i * 3 + 2] + ROW[b + 3]); } } y *= sy; if (y < o[OF[i]]) o[OF[i]] = y; } return o;
}

// ---------------------------------------------------------------- the scenes
/** what happens: a shoulder at a sprint; a slide into a man, from behind, from the side or from the front; a slide after a loose ball; a boot caught hard or lightly from behind */
type Kind = 'omuz' | 'arkadan' | 'yandan' | 'önden' | 'boş top' | 'sert' | 'hafif';
interface Case { kind: Kind; /** the other one comes from: 1 = his left */ side: 1 | -1; /** up or down the pitch */ way: 1 | -1; /** m/s before it happens */ v: number; ph: number; /** who is brought down, and by whom */ who: number; by: number; /** once he is up he runs on, or he turns back */ back?: boolean; /** what the slide does by chance */ seed?: number }
type J3 = [number, number, number];
interface Shot { /** s since he has gone down */ t: number; x: number; z: number; v: number; J: Record<string, J3>; Q: number[][]; low: Record<Part, number>; /** which way the other man goes, and where he is seen from him */ push: [number, number]; foe: [number, number] }
interface Film { c: Case; /** what the simulation calls it, and the clip that is drawn */ clip: string; drawn: string; /** s: when the simulation lets him go again */ lock: number; s: Shot[] }
function play(c: Case): Film[] {
  R = new Rng(40 + c.who); const s = new Sim({ half: 600, difficulty: 0.76, seed: c.seed ?? 7, human: false }, [0.8, 0.8]), a = s.ps[c.who], b = s.ps[c.by], u = c.way, side = c.side * u, hit = c.kind === 'omuz', loose = c.kind === 'boş top', light = c.kind === 'hafif', caught = light || c.kind === 'sert', v = new V3();
  s.setPhase('play'); s.set = null; s.dir = u > 0 ? [1, -1] : [-1, 1]; for (const p of s.ps) { s.resetPl(p); p.off = p !== a && p !== b; } for (const p of [a, b]) Object.assign(p, { speed: 1, skill: 0.8, vx: c.v * u, vz: 0, face: (Math.PI / 2) * u, think: 9, ph: c.ph });
  a.x = b.x = -10 * u; a.z = 0; b.z = -1.35 * side; if (hit) [a.power, b.power] = [0.76, 1.1]; if (loose) { a.x += 30 * u; a.z = 20; }
  if (c.kind === 'arkadan' || caught) { b.x -= 2.4 * u; b.z = -0.15 * side; b.vx = (c.v + 1) * u; } if (c.kind === 'yandan') { b.x += (c.v * 0.25 - 0.2) * u; b.z = -2.6 * side; b.vx = 0; b.vz = 5 * side; b.face = side > 0 ? 0 : Math.PI; } if (c.kind === 'önden') { b.x += (2.6 + c.v * 0.25) * u; b.z = -0.15 * side; b.vx = -5 * u; b.face = (-Math.PI / 2) * u; }
  s.ctrl = a; if (loose) s.putBall(b.x + 3 * u, b.z); else { s.putBall(a.x + 0.6 * u, 0); s.gain(a); a.ownT = 1; } s.sinceKick = 2; s.rules.contact = () => {};      // the referee waves it on: both get up and play
  // one duel, and nothing else that would get between them
  const K = s.clinch, charge = K.charge.bind(K), guide = K.guide.bind(K), slide = s.slide.bind(s); let n = 0; K.charge = () => false; s.tackle = s.slide = () => {}; s.skill = () => false; s.startKick = () => {}; (s as any).leap = () => {}; // nobody jumps over the slide
  const men = hit || caught ? [a] : loose ? [b] : [a, b], F = men.map((): Film => ({ c, clip: '', drawn: '', lock: 0, s: [] })), since = men.map(() => -1), lies = (p: Pl) => p.state === 'slide' || (p.state === 'down' && (light || !/^(stumble|trip)/.test(p.clip)));
  K.guide = (dt) => { for (const p of [a, b]) { p.wx = n > 14 ? (c.back ? -u : u) : c.v || hit ? u : 0; p.wz = 0; if (p === b && n <= 14 && (c.kind === 'önden' || c.kind === 'yandan')) { p.wx = Math.sin(p.face); p.wz = Math.cos(p.face); } /* he goes for the ball the way he comes */ p.run = true; p.shuffle = false; } if (n < 6) a.rub.poise = 0.3; guide(dt); };
  const A: any = new Actors(s, TEAM, TEAM); A.sync(true);
  for (let i = 0; i < 200; i++) {
    if (n === 6) { if (hit) charge(b, a); else if (caught) s.knock(a, a.vx * 0.8 + b.vx * 0.2, a.vz, light ? 0.36 : 0.8, true, b, false); else slide(b); } A.prev(); s.step(DT, newInput()); s.events.length = 0; n++; A.update(DT, 1, CAM, i * DT, 900);
    men.forEach((p, k) => { const f = F[k], q = A.a[p.id], o = p === a ? b : a; if (lies(p)) { if (since[k] < 0) { since[k] = 0; f.clip = p.clip; f.drawn = (light ? undefined : fallen(p.clip, p.id))?.name ?? p.clip; } else since[k] += DT; f.lock = since[k]; } else if (since[k] >= 0) since[k] += DT; if (since[k] > f.lock + 0.5) return;
      f.s.push({ t: since[k], x: p.x, z: p.z, v: hyp(p.vx, p.vz), J: Object.fromEntries(BONE.map((m, j) => [m, A.joint(q, j, v).toArray() as J3])), Q: q.view.rig.list.map((o: any) => o.quaternion.toArray()), low: lows(q), push: [o.vx, o.vz], foe: [o.x - p.x, o.z - p.z] }); });  }
  return F.filter((f) => f.clip);
}
const ALL: Film[] = []; let turn = 0;
for (const side of [1, -1] as const) for (const way of [1, -1] as const) for (let k = 0; k < STEPS; k++) {
  const o = () => { const i = turn++, m = (i + Math.floor(i / 12)) % 4; /* every scene gets everybody in the end */ return { side, way, ph: (0.14 + k * 0.46) % 1, who: 7 + m, by: 17 + m, seed: 3 + i }; };
  for (const back of [false, true]) ALL.push(...play({ kind: 'omuz', v: 8, back, ...o() })); for (const kind of ['arkadan', 'yandan', 'önden'] as const) for (const v of [0, 7.5]) ALL.push(...play({ kind, v, back: way < 0, ...o() })); for (const v of [0, 8]) ALL.push(...play({ kind: 'boş top', v, back: side < 0, ...o() })); for (const kind of ['sert', 'hafif'] as const) ALL.push(...play({ kind, v: 7.5, back: way < 0, ...o() }));
}
const F = ALL.filter((f) => f.c.kind !== 'hafif'), LIGHT = ALL.filter((f) => f.c.kind === 'hafif');

// ---------------------------------------------------------------- what is measured
const TOUCH = 0.03, SIDES = ['L', 'R'] as const, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const down = (q: Shot, p: Part) => q.low[p] < TOUCH, flat = (q: Shot, s: 'L' | 'R') => down(q, `boot${s}`) && q.J[`foot${s}`][1] < 0.16, tilt = (q: Shot) => DEG * Math.acos(Math.min(1, (q.J.neck[1] - q.J.hips[1]) / hyp(...q.J.neck.map((x, k) => x - q.J.hips[k]))));
/** the worst of it, when that was and what it was */
interface Peak { x: number; t: number; n: string }
const peak = (a: [number, number, string?][]) => a.reduce<Peak>((m, [x, t, n = '']) => (x > m.x ? { x, t, n } : m), { x: 0, t: -1, n: '-' });
function judge(f: Film) {
  const S = f.s, on = Math.max(2, S.findIndex((q) => q.t >= 0)), y = (i: number) => S[i].J.hips[1], lay = S.findIndex((q, i) => i > on && y(i) < 0.42), I = S.map((_, i) => i).filter((i) => i >= on), all = I.filter((i) => S[i].t > 0.1), rises = I.filter((i) => i > lay && S[i].t > 0.5 && S[i].t < f.lock + 0.3) /* up to there he falls */, locked = rises.filter((i) => S[i].t <= f.lock);
  /** s: when he begins to get up, as `getsUp` of clips.ts has it */ const c = CLIPS[f.drawn], begins = c.rises === undefined ? 0.5 : f.lock - (c.dur - c.rises) * Math.min(1, (f.lock - 0.5) / (c.dur - 0.5));
  const pace = (i: number, j: string) => hyp(S[i].J[j][0] - S[i - 1].J[j][0], S[i].J[j][2] - S[i - 1].J[j][2]) / DT, moved = (i: number) => hyp(S[i].x - S[i - 1].x, S[i].z - S[i - 1].z) / DT, own = (i: number, j: string) => Math.max(0, pace(i, j) - (S[i].v < 0.4 && moved(i) < 0.4 ? 0 : Math.max(S[i].v, S[i - 1].v, moved(i)))), angle = (i: number, j: number) => { const a = S[i].Q[j], b = S[i - 1].Q[j]; return 2 * DEG * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))); }, yaw = (i: number) => Math.atan2(S[i].J.thighL[0] - S[i].J.thighR[0], S[i].J.thighL[2] - S[i].J.thighR[2]);
  const up = locked.filter((i) => y(i) > 0.35 && y(i) < 0.85 && S.slice(i, i + 12).every((q) => q.J.hips[1] > y(i) - 0.04)), share = (g: (q: Shot) => boolean) => up.filter((i) => g(S[i])).length / (up.length || 1), palm = (q: Shot) => down(q, 'palmL') || down(q, 'palmR');
  const bend = (i: number, g: (q: Shot) => number) => g(S[i]) - 2 * g(S[i - 1]) + g(S[i - 2]); let run = 0; const loose = (L: number[]): [number, number][] => { run = 0; return L.map((i) => [(run = PARTS.some((p) => S[i].low[p] < TOUCH + 0.01) ? 0 : run + DT), S[i].t]); };
  // a palm that lands or leaves is not under load yet: it has to lie there for two pictures before and after
  const loaded = (i: number, s: string) => [-2, -1, 0, 1, 2].every((k) => S[i + k]?.low[`palm${s}` as Part] < TOUCH), end = S.find((q) => q.t > f.lock)!, last = locked.at(-1)!, foot = SIDES.find((s) => down(S[last], `boot${s}`)); let from = last; while (foot && from > lay && down(S[from - 1], `boot${foot}`)) from--; const press = locked.filter((i) => palm(S[i])).at(-1);
  return {
    /** s nothing at all carries him: on his way up, and in his first steps */ air: peak(loose(locked)), hang: peak(loose(rises.filter((i) => S[i].t > f.lock))), /** m/s a palm that holds him slides more than he does himself, and the same for a flat boot */ hand: peak(locked.filter((i) => S[i].v < 1.6).flatMap((i) => SIDES.filter((s) => loaded(i, s)).map((s): [number, number, string] => [own(i, 'hand' + s), S[i].t, s]))), boot: peak(locked.flatMap((i) => SIDES.filter((s) => y(i) > 0.5 && flat(S[i], s) && flat(S[i - 1], s)).map((s): [number, number, string] => [own(i, 'foot' + s), S[i].t, s]))),
    /** m of his skin in the turf */ deep: peak(I.flatMap((i) => PARTS.map((p): [number, number, string] => [-S[i].low[p], S[i].t, p]))), /** degrees a joint turns in one picture more than in the one before */ snap: peak(all.flatMap((i) => BONE.map((n, j): [number, number, string] => [angle(i, j) - angle(i - 1, j), S[i].t, n]))),
    /** m by which the way of his hips changes from one picture to the next, without what the simulation itself moves him by */ jolt: peak(rises.map((i) => [hyp(...[0, 1, 2].map((k) => bend(i, (q) => q.J.hips[k] - (k === 0 ? q.x : k === 2 ? q.z : 0)))), S[i].t])), /** m/s the simulation pushes him while he stands still: two men who lie in the same spot */ shove: peak(I.map((i) => [moved(i) - Math.max(S[i].v, S[i - 1].v), S[i].t])),
    /** degrees a second his trunk comes up (before that he may still be rolling over), m/s his hips do */ whip: peak(rises.filter((i) => S[i].t >= begins).map((i) => [(tilt(S[i - 1]) - tilt(S[i])) / DT, S[i].t])), climb: peak(rises.map((i) => [(y(i) - y(i - 1)) / DT, S[i].t])), /** degrees he turns in one picture: once his hips are up */ spin: peak(rises.filter((i) => y(i) > 0.6).map((i) => [Math.abs(wrap(yaw(i) - yaw(i - 1))) * DEG, S[i].t])),
    /** share of his way up with a palm, a knee and a flat boot on the turf */ palm: share(palm), knee: share((q) => q.low.kneeL < 0.05 || q.low.kneeR < 0.05), sole: share((q) => SIDES.some((s) => flat(q, s))),
    /** s between the last palm and the boot that carries him from then on, less than nothing = both together, and how long he has stood on that boot when he runs */ gap: press === undefined ? 0 : S[from].t - S[press].t, stand: foot ? f.lock - S[from].t : 0, /** degrees he leans when he runs off, and how high his hips are then */ lean: tilt(end), high: end.J.hips[1],
  };
}
const say = (ok: boolean, text: string) => { if (!ok) bad++; console.log(`${ok ? '  tamam' : '✗ HATA '}  ${text}`); };
/** no more than that: limit, digits, unit and what it is */
const MOST: Record<string, [number, number, string]> = { air: [0.07, 2, 's kalkarken hiçbir yeri yere değmiyor'], hang: [0.1, 2, 's koşmaya başlarken iki ayağı da havada'], hand: [1, 2, 'm/s yük taşıyan avuç kayıyor'], boot: [0.6, 2, 'm/s basan taban kayıyor'], deep: [0.08, 3, 'm çimin içinde'], snap: [45, 0, '° eklem tek karede hızlanıyor'], jolt: [0.05, 3, 'm kalça tek karede yön değiştiriyor'], whip: [400, 0, '°/s gövde doğruluyor'], climb: [2.7, 2, 'm/s kalça yükseliyor'], spin: [12, 1, '° tek karede dönüyor'], gap: [0.12, 2, 's avuç kalktıktan sonra taban henüz basmıyor'] };
/** and no less than that */
const LEAST: Record<string, [number, number, string]> = { stand: [0.3, 2, 's koşudan önce taban yerde'], lean: [12, 0, '° öne eğik koşmaya başlıyor'], high: [0.9, 2, 'm kalça yüksekliği'] };
const J = F.map(judge), base = (f: Film) => f.drawn.replace('_M', ''), NAMES = [...new Set(F.map(base))].sort(), of = (n: string) => F.map((_, i) => i).filter((i) => base(F[i]) === n), num = (x: any): number => (typeof x === 'number' ? x : x.x);
console.log(`Yerden kalkış: ${F.length} düşüş ve kayış, ${LIGHT.length} hafif çelme, gerçek iskelet ve ten`);
for (const n of NAMES) {
  const I = of(n), locks = I.map((i) => F[i].lock), mean = (k: 'palm' | 'knee' | 'sole') => Math.round((100 * I.reduce((a, i) => a + J[i][k], 0)) / I.length), fine: string[] = [], tell = (ok: boolean, text: string) => { if (ok) fine.push(text); else say(false, text); };
  console.log(`\n${n}: ${I.length} film (${[...new Set(I.map((i) => F[i].c.kind))].join(', ')}; aynalı ${I.filter((i) => F[i].drawn.endsWith('_M')).length}), ${Math.min(...locks).toFixed(2)}-${Math.max(...locks).toFixed(2)} s; yükselirken yerde: avuç %${mean('palm')}, diz %${mean('knee')}, taban %${mean('sole')}`);
  for (const [k, [m, d, text]] of Object.entries(MOST)) { const w = I.reduce((a, b) => (num((J[b] as any)[k]) > num((J[a] as any)[k]) ? b : a)), p = (J[w] as any)[k]; tell(num(p) <= m, num(p) <= m ? `${num(p).toFixed(d)} ${text}` : `${num(p).toFixed(d)} ${text} (${F[w].c.kind} ${F[w].c.v} m/s, ${(p.t ?? 0).toFixed(2)}. s ${p.n ?? ''})`); }
  for (const [k, [m, d, text]] of Object.entries(LEAST)) { const x = Math.min(...I.map((i) => num((J[i] as any)[k]))); tell(x >= m, `${x.toFixed(d)} ${text}`); }
  if (fine.length) say(true, fine.join(', '));
}

console.log('\nHafif çelme: yere inmeden toparlar');
{ const low = Math.min(...LIGHT.flatMap((f) => f.s.map((q) => q.J.hips[1]))), lock = Math.max(...LIGHT.map((f) => f.lock)), palms = LIGHT.filter((f) => f.s.some((q) => down(q, 'palmL') || down(q, 'palmR') || down(q, 'kneeL') || down(q, 'kneeR'))).length, pace = Math.min(...LIGHT.filter((f) => !f.c.back).map((f) => f.s.at(-1)!.v));
  say(lock < 0.62, `${lock.toFixed(2)} s sonra yeniden koşuyor`); say(low > 0.6, `${low.toFixed(2)} m kalça en alçakta`); say(!palms, `${palms} filmde avuç veya diz yerde`); say(pace > 4, `${pace.toFixed(1)} m/s ile koşusunu sürdürüyor`); }

console.log('\nDüşüş yönü iten oyuncuyla tutarlı');
/** where he falls: +1 the way he is pushed (by a shoulder: away from it, by a slide: the way that goes), -1 against it, over the leg that has caught him. Which of the falls it is has been up to the simulation */
const AWAY: [Kind, RegExp, number, string][] = [['omuz', /^fallside/, 1, 'omuz yiyen itildiği yana'], ['arkadan', /^fall(_M)?$/, 1, 'arkadan gelince öne'], ['arkadan', /^fallside/, -1, 'arkadan gelip yanına kayınca bacağın üstüne'], ['önden', /^fallback/, 1, 'duran, önden gelince arkaya'], ['önden', /^(fall|tumble)(_M)?$/, -1, 'koşan, önden gelince bacağın üstünden öne'], ['yandan', /^fallside/, -1, 'yandan gelince bacağın üstüne']];
for (const [kind, clip, sign, text] of AWAY) {
  const L = F.filter((f) => f.c.kind === kind && clip.test(f.clip)), cos = L.map((f) => { const hit = f.s.find((q) => q.t >= 0)!, [x, z] = kind === 'omuz' ? [-hit.foe[0], -hit.foe[1]] : hit.push, q = f.s.find((q) => q.t > 0.3 && tilt(q) > 65) ?? f.s.at(-1)!, a = q.J.neck[0] - q.J.hips[0], b = q.J.neck[2] - q.J.hips[2]; return (sign * (a * x + b * z)) / (hyp(a, b) * hyp(x, z) || 1); });
  say(L.length > 0 && Math.min(...cos) > 0.3, `${text}: ${L.length} film, yön uyumu en az ${Math.min(...cos).toFixed(2)}`);
}

console.log('\nHerkes aynı şekilde kalkmıyor');
{ const G = new Rig(PACK.player.bones), P = newPose(), look = (n: string, t: number) => { sampleClip(CLIPS[n], t, P); G.apply(P); return G.wp.map((p) => p.clone()); };
  for (const n of ['fall', 'fallback', 'fallside', 'slide']) { const c = CLIPS[n], from = c.rises ?? 0.5, far = Array.from({ length: 12 }, (_, i) => from + ((c.dur - from) * i) / 11).map((t) => { const a = look(n, t), b = look(n + '2', t); return a.reduce((m, p, i) => Math.max(m, p.distanceTo(b[i])), 0); }), seen = [n, `${n}_M`, `${n}2`, `${n}2_M`].map((k) => F.filter((f) => f.drawn === k).length); say(Math.max(...far) > 0.15 && seen[0] + seen[1] > 0 && seen[2] + seen[3] > 0, `${n}: iki yolun eklemleri ${(Math.max(...far) * 100).toFixed(0)} cm ayrılıyor, filmlerde ${seen[0]}+${seen[1]} ve ${seen[2]}+${seen[3]} (düz+aynalı)`); } }

// ---------------------------------------------------------------- only told: a ball that comes straight back is the simulation's business
{ let won = 0, back = 0, same = 0, lying = 0, min = 0; for (let seed = 1; seed <= 20 * STEPS; seed++) {
    const s = new Sim({ half: 90, difficulty: 0.76, seed, human: false }, [0.8, 0.8]); s.setPhase('kickoff'); let had: Pl | null = null, open: { t: number; by: Pl; from: Pl | null } | null = null;
    for (let i = 0; i < 60 * 90; i++) {
      const before = had; s.step(DT, newInput()); for (const e of s.events) if (e.e === 'steal') { won++; open = { t: s.now, by: e.p, from: before && before.team !== e.p.team ? before : null }; } s.events.length = 0; const o = s.ball.owner; if (o) had = o; if (!open) continue;
      if (s.now - open.t > 1 || s.phase !== 'play') open = null; else if (o && o.team !== open.by.team) { back++; if (o === open.from) same++; if (open.by.state === 'slide' || open.by.state === 'down') lying++; open = null; }
    } min += 1.5; }
  const push = J.map((j, i) => ({ x: j.shove.x, f: F[i], t: j.shove.t })).reduce((a, b) => (b.x > a.x ? b : a));
  console.log(`\nBilgi (benzetimin işi, sınanmıyor): ${min} dakikalık yapay zekâ maçında kazanılan ${won} topun ${back} tanesi 1 s içinde rakibe dönüyor; ${same} kez topu kaptıran hemen geri alıyor, ${lying} kez kazanan o sırada hâlâ yerde`);
  console.log(`Bilgi: üst üste düşenleri benzetim yerdeyken ayırıyor, en çok ${push.x.toFixed(1)} m/s (${push.f.c.kind} ${push.f.c.v} m/s, ${push.t.toFixed(2)}. s)`); }
console.log(`\n${bad ? `${bad} HATA` : 'Hepsi tamam'}, ${((Date.now() - started) / 1000).toFixed(1)} s`); process.exit(bad ? 1 : 0);
