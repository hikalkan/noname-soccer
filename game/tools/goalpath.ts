// node --experimental-transform-types tools/goalpath.ts - gol sevincinin kamerası yolunu önceden görüyor mu, özel golün tekrarı ayaktan ağa tek harekette mi anlatılıyor
// 1. Kurulu sahneler, gerçek iskeletler: golcünün duracağı yerin önünde bekleyen rakipler, etrafına koşan arkadaşlar ve maçtaki gibi yürüyüp kalecisini teselliye giderken yandan önüne giren biri. Yanında aynı golü rakipleri hiç görmeyen bir mercek çeker: o önünü kapattırıyorsa sahne gerçekten zordur
//    Yürüyenin duracağı yer elle yazılmaz: sahne önce onsuz oynanır, görmeyen merceğin önünü en uzun kapatacağı yer bulunur. Kamera değişse de sahne zor kalır
// 2. Tekrar: elle yazılmış bantlar. Süre ve kareler değişmez, ray topla birlikte gider, mercek vuruşa yaklaşıp geri çekilir, yolda topa kapanıp yeniden açılmaz, ağda top ve kaleci aynı karededir; sıradan gol ve ikinci bakış eskisi gibidir
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import type { Clock } from '../src/game/actors.ts';
import { clamp, DEG, hypot, lerp, Rng } from '../src/core/math.ts';
import { Director } from '../src/game/director.ts';
import { F } from '../src/game/field.ts';
import { COVER, feeling, GREAT, Party, plan, REACH, sees, Show, Tape, weight, type Goal, type Strike, type Take } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { strike } from '../src/game/story.ts';
import { newInput, type KickKind } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const T0 = Date.now(), DT = 1 / 60, G = globalThis as any, V3 = THREE.Vector3, CAM = new THREE.PerspectiveCamera(), IDLE = newInput(); type V = THREE.Vector3;
let dice = new Rng(1), bad = 0; Math.random = () => dice.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); }, pc = (x: number) => `%${(100 * x).toFixed(1)}`, top = (a: number[]) => Math.max(0, ...a);

// the real Actors with real bones; only skin and canvas are left out, as in tools/partycam.ts
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors, blow, pass } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} };

// ------------------------------------------------------------------ 1. the celebration
/** Metres on the right half, for a goal scored with z > 0; the others are its mirror images. foes = where rivals stand: from where the scorer comes to rest, so far round from his way to the side of the lens, radians, and so many metres off, or as a place on the pitch. mates = friends who are close by and gather around him at once. walks = one more rival comes in from the side and stays (Walk) */
interface Scene { name: string; clip: string; late: boolean; pal: boolean; hero: [number, number]; foes: { round: number; off: number }[] | [number, number][]; mates?: [number, number][]; walks?: boolean }
const SCENES: Scene[] = [
  { name: 'son dakika, pasörüyle, önüne biri yürür', clip: 'roar', late: true, pal: true, hero: [41, 6], foes: [{ round: 0.4, off: 2.6 }], walks: true },
  { name: 'asist, kalabalıkta, önüne biri yürür', clip: 'fistpump', late: false, pal: true, hero: [40, 8], foes: [{ round: 0.8, off: 3 }], mates: [[35, 3], [33, 14], [31, 8], [37, 17]], walks: true },
  { name: 'iki sırt', clip: 'badge', late: false, pal: false, hero: [41, 6], foes: [{ round: 0.3, off: 2.8 }, { round: 0.9, off: 2.9 }] },
  { name: 'kale önünde kalanlar, biri de yürür', clip: 'kneeslide', late: false, pal: false, hero: [46.5, 1], foes: [[48.4, 4], [43.6, 5], [48.6, 8], [43.8, 10.5]], walks: true },
];
/** a friend already runs beside him in the first picture, his arms swing before that face: here a choice that goes by the bones of this very picture is another one at every frame rate */
const CLOSE: Scene = { ...SCENES[1], clip: 'kneeslide', mates: [[39, 9.6], [33, 14], [31, 8]] };
/** blind = this lens knows nothing of the rivals */
interface Window { name: string; aspect: number; blind?: boolean }
const WINDOWS: Window[] = [{ name: '16:9', aspect: 16 / 9 }, { name: '32:9', aspect: 32 / 9 }, { name: '9:16', aspect: 9 / 16 }, { name: 'görmeyen 16:9', aspect: 16 / 9, blind: true }, { name: 'görmeyen 32:9', aspect: 32 / 9, blind: true }];
/** the measures of tools/partycam.ts */
const ENDS: [string, number][] = [['head', 0.24], ['handL', 0], ['handR', 0], ['footL', -0.08], ['footR', -0.08]];
const LIMB: [string, string, number][] = [['hips', 'chest', 0.15], ['chest', 'neck', 0.12], ['armL', 'armR', 0.09], ['head', 'head', 0.115], ...['L', 'R'].flatMap((s) => ([['arm', 'fore', 0.05], ['fore', 'hand', 0.04], ['thigh', 'shin', 0.085], ['shin', 'foot', 0.055]] as const).map(([a, b, r]): [string, string, number] => [a + s, b + s, r]))];
const seg = (e: V, p: V, a: V, b: V) => { const d1 = p.clone().sub(e), d2 = b.clone().sub(a), d3 = e.clone().sub(a), A = d1.dot(d1), E = d2.dot(d2), B = d1.dot(d2), c = d1.dot(d3), f = d2.dot(d3), n = A * E - B * B; let s = E < 1e-9 ? clamp(-c / A, 0, 1) : n > 1e-9 ? clamp((B * f - c * E) / n, 0, 1) : 0, t = E < 1e-9 ? 0 : (B * s + f) / E; if (t < 0 || t > 1) { t = clamp(t, 0, 1); s = clamp((B * t - c) / A, 0, 1); } return d3.addScaledVector(d1, s).addScaledVector(d2, -t).length(); };
/** one picture: somebody large in the foreground, somebody before his face, the edge the scorer comes to (1), the man he thanks is in it, metres to the scorer, degrees per second */
interface Frame { front: boolean; mask: boolean; edge: number; pal: boolean; far: number; turn: number }
/** the lens in one picture: seconds of the match since the goal, where it stands, which way it looks and how far it opens, metres to the scorer, and where that one stands */
interface Look { t: number; P: V; yaw: number; pitch: number; tan: number; far: number; x: number; z: number }
/** path = the lens seen from the scorer, every half second; way = what the lens has chosen for this goal; foes = where the rivals of this scene stood at the end */
interface Shot { scene: Scene; win: Window; f: Frame[]; path: V[]; looks: Look[]; way: string; foes: [number, number][] }
/** Somebody who goes to comfort his keeper, as Party.mourn() has it in a match: where he sets off, and where the keeper stands */
interface Walk { from: [number, number]; keeper: [number, number] }
/** seconds after the goal at which he sets off and at which he is there; metres he walks, and from the keeper at which he stops (COMFORT in highlight.ts) */
const WALK = { SETS: 0.55, THERE: 1.5, WAY: 3, STOPS: 1.02 };
/** Would somebody at x, z be large in the foreground of this picture? As `front` below, a little stricter, because he does not stop on the centimetre */
const looms = (q: Look, x: number, z: number, aspect: number) => { const dx = x - q.P.x, dz = z - q.P.z, hx = q.x - q.P.x, hz = q.z - q.P.z, l = hypot(hx, hz), on = (dx * hx + dz * hz) / l, off = Math.abs(dx * hz - dz * hx) / l, d = hypot(dx, dz), [u, , ahead] = sees(q.P, q.yaw, q.pitch, q.tan, aspect, { x, y: 1.25, z }); return ahead > 0 && Math.abs(u) < 0.97 && d > 1.76 && hypot(d, q.P.y) < 0.6 * q.far && !(on < l - 0.7 && off < 0.8 + on * 0.05); };
/** From the rehearsal: he crosses the picture from one side and stops where he is large in it for the longest time. Nobody stands in his way, and he in nobody's */
function crosses({ looks, foes, win: { aspect } }: Shot): Walk {
  const late = looks.filter((q) => q.t > WALK.THERE); let best!: Walk, most = -Infinity;
  for (let i = 0; i < late.length; i += 12) for (const part of [0.36, 0.4, 0.44, 0.48, 0.52]) for (const off of [0.95, 1.02, 1.1, 1.2, -0.95, -1.02, -1.1, -1.2]) {
    const { P, x: hx, z: hz } = late[i], l = hypot(hx - P.x, hz - P.z), rx = ((hz - P.z) / l) * Math.sign(off), rz = (-(hx - P.x) / l) * Math.sign(off), at = (m: number): [number, number] => [lerp(P.x, hx, part) + rx * (Math.abs(off) + m), lerp(P.z, hz, part) + rz * (Math.abs(off) + m)], from = at(-WALK.WAY), stop = at(0), keeper = at(WALK.STOPS);
    const clash = [from, stop, keeper].filter(([x, z]) => Math.abs(x) > F.HX - 0.6 || Math.abs(z) > F.HZ - 1 || foes.some(([a, b]) => hypot(a - x, b - z) < 1.4) || looks.some((q) => hypot(q.x - x, q.z - z) < 1.6)).length, worth = late.filter((q) => looms(q, ...stop, aspect)).length - 1000 * clash; if (worth > most) { most = worth; best = { from, keeper }; }
  }
  return best;
}

/** plays a scene once and films it through every window. end = which goal, half = which side of it, nth = the first or the second way of that kind of goal, walk = null: without the man who walks, dt = seconds between two pictures */
function film(scene: Scene, end: 1 | -1, half: 1 | -1, nth: number, walk: Walk | null = null, windows = WINDOWS, dt = DT): Shot[] {
  dice = new Rng(40 + nth); const S = new Sim({ half: 80, difficulty: 0.76, seed: 61, human: false }, [0.8, 0.8]), A = new Actors(S, TEAM, TEAM) as any, hero = S.ps[9], pal = scene.pal ? S.ps[8] : null; S.dir = [end, -end] as typeof S.dir; S.setPhase('play'); S.set = null;
  for (const p of S.ps) { S.resetTo(p); p.x = end * (p.team ? 24 : p.idx ? 18 : -48); p.z = half * ((p.idx - 5) * 5 + (p.team ? 0 : 2)); } const put = (p: { x: number; z: number }, x: number, z: number) => { p.x = end * x; p.z = half * z; }, [hx, hz] = scene.hero, l = hypot(43 - hx, 23 - hz), way = Math.atan2(43 - hx, 23 - hz), rx = hx + ((43 - hx) / l) * 7, rz = hz + ((23 - hz) / l) * 7;
  put(hero, hx, hz); put(S.ps[11], 48, 14 /* the keeper has been beaten */); const side = -end /* highlight.ts, view(): the lens goes by his half of the pitch alone, not by the goal, so in the mirror of the other goal it is on his other side */; if (pal) put(pal, hx + Math.sin(way - side * 1.2) * 5, hz + Math.cos(way - side * 1.2) * 5);
  scene.foes.forEach((q, i) => { if (Array.isArray(q)) put(S.ps[13 + i], q[0], q[1]); else put(S.ps[13 + i], rx + Math.sin(way + side * q.round) * q.off, rz + Math.cos(way + side * q.round) * q.off); });
  scene.mates?.forEach(([x, z], i) => put(S.ps[[5, 6, 7, 10][i]], x, z)); const walker = S.ps[12], keeper = S.ps[11]; if (walk) { [walker.x, walker.z] = walk.from; [keeper.x, keeper.z] = walk.keeper; }
  for (const p of S.ps) p.face = Math.atan2(end * 50 - p.x, -p.z); S.putBall(end * (F.HX - 0.6), half); Object.assign(S.ball, { vx: end * 12, last: hero, lastTeam: 0 }); S.sinceKick = 0.2; S.events.length = 0; A.sync(true); let e: Goal | undefined; for (let i = 0; i < 40 && !e; i++) { A.prev(); S.step(DT, IDLE); A.update(DT, 1, CAM, i * DT, 900); e = S.events.find((q) => q.e === 'goal') as Goal | undefined; S.events.length = 0; }
  if (!e || e.team) throw Error(`${scene.name}: gol olmadı`); const g: Goal = { ...e, by: hero, own: false, pen: false, hot: false, how: 'shot', dist: 11 }; S.lastShot = { by: hero, t: S.now }; S.shotFrom = 11; S.score[0] = scene.late ? 2 : 1; S.score[1] = scene.late ? 1 : 0; S.lastMinute = scene.late;
  const party = new Party(S, hero, 0, end, scene.clip, '', { pal, mood: feeling(g, S, 0), unlucky: null }), show = new Show(weight(g, S, 1) >= GREAT, false), C: Clock = { acc: 0, ts: 1, tsWant: 0.3, stop: 0.13, slow: 1.1, due: DT }; A.party = party;
  if (walk) { const { sad } = party as any; for (const g of sad) g.to = null; Object.assign(sad.find((g: any) => g.p === walker), { to: keeper, wait: WALK.SETS }); (party as any).mind(walker).on = true; } /* the walk itself is the one of highlight.ts, only who takes it is told here */
  const J = (id: number, k: string, y = 0): V => { const q: V = A.joint(A.a[id], A.a[id].view.rig.idx[k], new V3()); q.y += y; return q; }, body = A.a[hero.id], eyes = windows.map((win) => { const cam = new THREE.PerspectiveCamera(40, win.aspect, 0.1, 300); return { win, cam, D: new Director({ cam, post: { setDof() {} }, focusShadows() {} } as any, A), was: new V3(), shot: { scene, win, f: [], path: [], looks: [], way: '', foes: [] } as Shot }; });
  const see = (on: boolean) => { for (const p of S.ps) if (p.team) A.a[p.id].view.root.visible = on; }, step = Math.round(0.5 / dt); let on = -1;
  for (let i = 0, last = Infinity; i * dt < last; i++) {
    let sdt = pass(C, dt); C.acc += sdt; while (C.acc >= DT) { C.acc -= DT; const q = C.stop; A.prev(); party.step(DT); S.step(DT, IDLE); S.events.length = 0; sdt -= blow(C, q); } A.update(sdt, C.acc * 60, CAM, i * dt, 900);
    const cue = show.step(dt); if (cue === 'react') break; if (cue === 'tape') last = i * dt + COVER; if (cue === 'hero') on = i; if (on < 0) continue;
    const nose: V = A.joint(body, body.view.rig.idx.head, new V3(), 0, 0.08, 0.12), hips = J(hero.id, 'hips');
    for (const { win, cam, D, was, shot } of eyes) {
      if (win.blind) see(false); if (i === on) for (let k = 0; k < nth; k++) { D.heroId = hero.id; D.heroSide = party.side; D.top = REACH[party.clip] ?? 0; D.cut('hero'); if (k < nth - 1) D.update(dt, S, i * dt, C.ts); } D.update(dt, S, i * dt, C.ts); if (win.blind) see(true); if (i === on) shot.way = JSON.stringify([(D as any).way, D.heroSide]);
      const P = cam.position, far = P.distanceTo(hips), dir = cam.getWorldDirection(new V3()), inside = (id: number, y = 1.2) => { const q = J(id, 'chest').project(cam); return q.z < 1 && Math.abs(q.x) < 1.05 && Math.abs(q.y) < y; }; A.clearLens(cam, 1.7, hero.id); A.sight(cam, hero.id); const shown = (a: any) => a !== body && a.view.root.visible;
      shot.f.push({ front: A.a.some((a: any, id: number) => shown(a) && id !== pal?.id && a.view.root.position.distanceTo(P) < far * 0.62 && inside(id, Infinity)), mask: A.a.some((a: any) => shown(a) && hypot(a.view.root.position.x - body.x, a.view.root.position.z - body.z) < 5 && LIMB.some(([p, q, r]) => seg(P, nose, A.joint(a, a.view.rig.idx[p], new V3()), A.joint(a, a.view.rig.idx[q], new V3())) < r)), edge: Math.max(...ENDS.map(([j, y]) => { const q = J(hero.id, j, y); q.y = Math.max(0, q.y); q.project(cam); return Math.max(Math.abs(q.x), Math.abs(q.y)); })), pal: !!pal && shown(A.a[pal.id]) && inside(pal.id), far, turn: i > on ? dir.angleTo(was) / DEG / dt : 0 });
      const h = body.view.root.position; shot.looks.push({ t: party.t, P: P.clone(), yaw: Math.atan2(dir.x, dir.z), pitch: Math.asin(dir.y), tan: Math.tan((cam.fov * DEG) / 2), far, x: h.x, z: h.z });
      was.copy(dir); if ((i - on) % step === 0) shot.path.push(P.clone().sub(h)); for (const a of A.a) a.view.root.visible = true;
    }
  }
  A.party = null; return eyes.map((q) => ({ ...q.shot, foes: scene.foes.map((_, i): [number, number] => [S.ps[13 + i].x, S.ps[13 + i].z]) }));
}
/** the man who walks, for this goal */
const walk = (scene: Scene, end: 1 | -1, half: 1 | -1, nth: number) => (scene.walks ? crosses(film(scene, end, half, nth, null, WINDOWS.slice(3, 4))[0]) : null);
{
  const L: Shot[] = [], share = (S: Shot[], is: (f: Frame) => boolean) => { const f = S.flatMap((s) => s.f); return f.filter(is).length / (f.length || 1); }, of = (name: string, scene?: Scene) => L.filter((s) => s.win.name === name && (!scene || s.scene === scene)); for (const scene of SCENES) for (const end of [1, -1] as const) for (const half of [1, -1] as const) for (const nth of [1, 2]) L.push(...film(scene, end, half, nth, walk(scene, end, half, nth)));
  console.log(`\n1. SEVİNÇ  ${SCENES.length} sahne, iki kale, iki yarı, türün ilk ve ikinci yolu; önünde iri duran biri olan kareler\n${''.padEnd(44)}${WINDOWS.map((w) => w.name.padStart(15)).join('')}`); for (const s of SCENES) console.log(`  ${s.name.padEnd(42)}${WINDOWS.map((w) => pc(share(of(w.name, s), (f) => f.front)).padStart(15)).join('')}`);
  const eyes = L.filter((s) => !s.win.blind), front = (n: string) => share(of(n), (f) => f.front); ok('sahneler gerçekten zor: rakipleri görmeyen merceğin önünü kapatırlar', front('görmeyen 16:9') > 0.1, pc(front('görmeyen 16:9')));
  { const hard = SCENES.map((s) => share(of('görmeyen 16:9', s), (f) => f.front)); ok('her biri kendi başına da zor', Math.min(...hard) > 0.05, `en kolayı ${pc(Math.min(...hard))}, ${SCENES[hard.indexOf(Math.min(...hard))].name}`); }
  for (const n of ['16:9', '32:9']) ok(`önünde iri kimse durmaz, ${n}`, front(n) < front(`görmeyen ${n}`) / 3, `${pc(front(n))}, görmeyen mercekte ${pc(front(`görmeyen ${n}`))}`); ok('golcünün yüzü kapanmaz', !eyes.some((s) => s.f.some((f) => f.mask)), pc(share(eyes, (f) => f.mask)) + ' kare');
  ok('golcü başından ayağına resimde', top(eyes.flatMap((s) => s.f.map((f) => f.edge))) < 1, top(eyes.flatMap((s) => s.f.map((f) => f.edge))).toFixed(2)); { const P = eyes.filter((s) => s.scene.pal).map((s) => ({ ...s, f: s.f.slice(-60) })); ok('son saniyede pasörü de resimde', share(P, (f) => f.pal) > 0.9, pc(share(P, (f) => f.pal))); }
  ok('uzaklaşarak kaçmaz, içine de girmez: 2,8 ile 11 m arası', eyes.every((s) => s.f.every((f) => f.far > 2.8 && f.far < 11)), `en çok ${top(eyes.flatMap((s) => s.f.map((f) => f.far))).toFixed(1)} m`); ok('savrulmaz: saniyede en çok 90 derece', top(eyes.flatMap((s) => s.f.map((f) => f.turn))) < 90, top(eyes.flatMap((s) => s.f.map((f) => f.turn))).toFixed(0));
  const w = walk(SCENES[0], 1, 1, 2), [a, b] = [0, 1].map(() => film(SCENES[0], 1, 1, 2, w)[0]); ok('aynı gol aynı yoldan çekilir', a.path.length > 3 && a.path.every((p, i) => p.distanceTo(b.path[i]) === 0));
  // which step of the match the first picture shows depends on the screen; what is chosen in it must not
  { let far = 0, same = true; for (const end of [1, -1] as const) for (const half of [1, -1] as const) { const [m, slow, fast] = [60, 30, 144].map((fps) => film(CLOSE, end, half, 1, null, WINDOWS.slice(0, 1), 1 / fps)[0]); for (const o of [slow, fast]) { same &&= o.way === m.way; far = Math.max(far, o.path[0].distanceTo(m.path[0])); } } ok('30, 60 ve 144 fps aynı yolu seçer, ilk karede en çok 15 cm fark', same && far < 0.15, `${(100 * far).toFixed(0)} cm${same ? '' : ', yollar ayrı'}`); }
}

// ------------------------------------------------------------------ 2. the replay
/** a goal on a tape of its own: metres from the line, across it at the strike and on the line, how high the ball is struck, which goal */
interface Case { name: string; how: KickKind; dist: number; z: number; to: number; y: number; s: 1 | -1 }
const CASES: Case[] = [{ name: 'vole', how: 'volley', dist: 13, z: 5, to: -2.4, y: 0.9, s: 1 }, { name: 'röveşata', how: 'bicycle', dist: 9, z: -3, to: 2, y: 1.8, s: -1 }, { name: 'kafa', how: 'header', dist: 8, z: 4, to: -2.8, y: 2.1, s: 1 }, { name: 'uzaktan', how: 'shot', dist: 27, z: -7, to: 2.7, y: 0.13, s: -1 }, { name: 'uzaktan, karşıdan', how: 'shot', dist: 23, z: 1, to: -3, y: 0.13, s: 1 }];
const HIT = 90;
function record({ how, dist, z, to, y, s }: Case): [Tape, Strike] {
  const T = new Tape(), fly = Math.round((dist / 24) * 60), line = HIT + fly, x0 = F.HX - dist, end = 1.5; let m!: Strike;
  for (let f = 0; f < line + 70; f++) {
    const u = (f - HIT) / fly, n = f - line, run = clamp((HIT - f) / 60, 0, 1.5) * 5, dive = clamp((f - HIT - 6) / Math.max(8, fly - 6), 0, 1), b = f < HIT ? { x: x0, y: Math.max(0.125, y), z } : n < 0 ? { x: lerp(x0, F.HX, u), y: Math.max(0.125, lerp(y, end, u) + 2.2 * u * (1 - u) * (fly / 60)), z: lerp(z, to, u) } : { x: F.HX + Math.min(1.7, n * 0.35), y: Math.max(0.125, end - 0.0015 * n * n), z: to };
    const men = Array.from({ length: 25 }, (_, i) => (i === 9 ? { x: x0 - 0.5 - run, z: z + run * 0.3 } : i === 11 ? { x: F.HX - 1, z: lerp(z * 0.15, to * 0.6, dive) } : { x: F.HX - 34 - (i % 11), z: (i % 11) * 5 - 25 })); if (f === HIT) T.kick(9);
    if (f === line) m = T.strike({ e: 'goal', team: 0, by: { id: 9 }, own: false, hot: false, dist, how, pen: false } as unknown as Goal, s, 11); T.push({ x: b.x * s, y: b.y, z: b.z }, men.map((p) => ({ x: p.x * s, z: p.z })));
  }
  return [T, m];
}
/** what a take shows in a frame of it: where in the picture that is, 1 = the edge */
const shows = (k: Take, i: number, aspect: number, q: { x: number; y: number; z: number }) => { const P = new V3(), L = new V3(), tan = k.at(i, P, L), [x, y, d] = sees(P, Math.atan2(L.x - P.x, L.z - P.z), Math.atan2(L.y - P.y, hypot(L.x - P.x, L.z - P.z)), tan, aspect, q); return d < 0.5 ? 9 : Math.max(Math.abs(x) / 0.97, Math.abs(y) / 0.872); };
/** the longest lens on the ball's way against the one at its two ends: below 1 it closes on the ball alone and opens again */
const pumps = (k: Take, m: Strike) => { const a = m.hit + 5 - k.from, b = m.line - 11 - k.from; return b - a < 4 ? 1 : Math.min(...k.tan.slice(a, b + 1)) / Math.min(k.tan[a], k.tan[b]); };
{
  const bads: Record<string, string[]> = {}, fail = (what: string, who: string) => (bads[what] ??= []).push(who), dips: [number, number][] = [], edge: number[] = [], nears: number[] = [];
  for (const c of CASES) for (const aspect of [9 / 16, 4 / 3, 16 / 9, 32 / 9]) {
    const [T, m] = record(c), who = `${c.name} ${aspect.toFixed(2)}`, [k] = plan(T, m, aspect, false), [old] = plan(T, { ...m, art: false }, aspect, false), [again] = plan(T, m, aspect, false), r = k.ride, at = (f: number) => k.clock[f - k.from]; if (!m.art) fail('nadir', who); if (old.ride || old.lean) fail('sıradan', who); if (!r || !k.lean) { fail('ray', who + ' yok'); continue; }
    /* the same take without the way it comes nearer: how far both are from the ball at the strike */ const rail = Object.create(k, { lean: { value: null } }) as Take, H = T.ball(m.hit), near = (q: Take) => { const e = q.eye(m.hit - k.from); return hypot(e.x - H.x, e.y - H.y, e.z - H.z); }, closer = near(k) / near(rail); nears.push(near(rail) - near(k)); if (closer > 0.85 || k.lean[0] > 0.001 || k.lean[k.n - 1] > 0.03) fail('yaklaş', `${who} ${closer.toFixed(2)}`);
    if (k.from !== old.from || strike(k) !== m.hit || strike(old) !== m.hit || [k, old].some((q) => q.secs < 3.39 || q.secs > 4.41)) fail('süre', `${who} ${k.secs.toFixed(2)} / ${old.secs.toFixed(2)} sn`); if (again.angle !== k.angle || !again.yaw.every((v, i) => v === k.yaw[i]) || !again.ride!.every((v, i) => v === r[i])) fail('aynı', who);
    const v = Array.from({ length: k.n - 1 }, (_, i) => (r[i + 1] - r[i]) / (k.clock[i + 1] - k.clock[i])), most = Math.max(...v), peak = k.clock[v.indexOf(most)]; if (r[0] > 0.02 || r[k.n - 1] < 0.999 || v.some((x) => x < -1e-6) || v[0] > most * 0.4 || v[k.n - 2] > most * 0.4 || v.some((x, i) => i > 0 && Math.abs(x - v[i - 1]) > most * 0.25) || peak < at(m.hit) - 0.1 || peak > at(m.line) + 0.35) fail('ray', `${who} en hızlı ${peak.toFixed(2)} sn, vuruş ${at(m.hit).toFixed(2)}, çizgi ${at(m.line).toFixed(2)}`);
    for (let i = 0; i < k.n; i++) edge.push(shows(k, i, aspect, T.ball(k.from + i))); if (edge.slice(-k.n).some((x) => x > 1)) fail('top', who); for (let i = k.over; i < Math.min(k.n, k.over + 7); i++) { const [x, z] = T.man(k.from + i, m.gk); if (shows(k, i, aspect, { x, y: 1, z }) > 1 || shows(k, i, aspect, T.ball(k.from + i)) > 1) { fail('kaleci', who); break; } } dips.push([pumps(k, m), pumps(old, m)]);
    const two = plan(T, m, aspect, true); if (!two[0].ride || two.slice(1).some((q) => q.ride || q.lean)) fail('ikinci', who);
  }
  const check = (name: string, key: string, note = '') => ok(name, !bads[key], bads[key]?.slice(0, 4).join(' | ') ?? note), least = Math.min(...dips.map(([a]) => a));
  console.log(`\n2. TEKRAR  ${CASES.length} özel gol, dört pencere`); check('vole, kafa, röveşata ve uzak vuruş nadir sayılır', 'nadir'); check('süre ve kareler aynı, vuruş karesi bandın saatinden yine okunur', 'süre'); check('ray topla gider: yumuşak kalkar, yolda en hızlıdır, ağda durur', 'ray'); check('mercek vuruşa yürüyerek yaklaşır, sonra rayına döner', 'yaklaş', `vuruşta ${Math.min(...nears).toFixed(1)}-${top(nears).toFixed(1)} m daha yakın`); check('top hep resimde', 'top', `kenara en çok ${top(edge).toFixed(2)}`); check('ağda top ve kaleci aynı karede', 'kaleci');
  /* LED.EASE lets it close by 0.12; a long lens from behind has never pumped, there both are 1 */ ok('yolda topa kapanıp yeniden açılmaz', least > 0.75, `en çok kapandığı ${least.toFixed(2)}, eskiden ${Math.min(...dips.map(([, b]) => b)).toFixed(2)}`); check('sıradan gol eskisi gibi', 'sıradan'); check('büyük golün ikinci bakışı eskisi gibi', 'ikinci'); check('aynı gol aynı kamera', 'aynı');
}
console.log(`\n${bad ? `${bad} HATA` : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exit(bad ? 1 : 0);
