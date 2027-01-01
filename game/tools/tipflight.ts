// node tools/tipflight.ts [flights per kind and side] - a keeper flies and turns the ball away with one glove, at the height of his hips or above his head: that glove and his other arm, measured on the real skeleton
// 1. the clips alone: they leave, meet the ball and land in the same moments as the save with both hands beside them, on both sides
// 2. real shots. ESKİ = the very same shots with the pose of that save, both arms up and his body as near to the ball as there: the glove at the ball has to be as exact as there, everything else has to be better.
//    That arm is long when it meets the ball, with the palm on the leather and well away from his face, and his body holds back for it bit by bit and catches up again
// 3. nobody else is drawn like that, and the match does not notice any of it
// Every limit is written here on purpose. The exit code is 1 when one of them is broken. Flights in vain: vainflight.ts, the clock held at the contact: contacts.ts
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Save } from '../src/game/types.ts';
import { CLIPS, sampleClip } from '../src/player/clips.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { CH, mirrorPose, newPose, Rig } from '../src/player/pose.ts';

const EACH = +(process.argv[2] ?? 10), W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, H = Math.SQRT1_2, hyp = Math.hypot, T0 = Date.now(); let R = new Rng(7), bad = 0; Math.random = () => R.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); };
const pick = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? NaN, clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), cm = (x: number) => (x * 100).toFixed(0) + ' cm', deg = (x: number) => x.toFixed(0) + '°';

// ------------------------------------------------------------------ the real Actors with real bones, as in tools/vainflight.ts; only skin and canvas are left out
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

type P = [number, number, number]; type Kind = 'mid' | 'top'; type S = 'L' | 'R';
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a: P) => hyp(...a), mix = (a: P, b: P, u: number): P => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u], angle = (a: P, b: P) => Math.acos(clamp(dot(a, b) / (len(a) * len(b) || 1), -1, 1)) * DEG;
const KINDS: Kind[] = ['mid', 'top'], SIDES: S[] = ['L', 'R'], ONE = /^gk_(mid|top)t(_M)?$/, /** second of the clip at which he is down */ LAND: Record<Kind, number> = { mid: 0.81, top: 0.95 };
const JOINTS = ['hips', 'chest', 'neck', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'toeL', 'toeR'];

console.log('1. Klipler');
{
  const drift: string[] = [], skew: string[] = [], a = newPose(), b = newPose(); for (const k of KINDS) {
    const n = CLIPS[`gk_${k}t`], x = CLIPS[`gk_${k}x`]; if (n.hit !== x.hit || n.dur !== x.dur || JSON.stringify(n.plant) !== JSON.stringify(x.plant)) drift.push(k + ' süreleri');
    for (let t = 0; t <= n.dur; t += 0.01) { sampleClip(n, t, a); sampleClip(x, t, b); if (Math.abs(a[CH.roll] - b[CH.roll]) > 0.01 || Math.abs(a[CH.lift] - b[CH.lift]) > 1e-4) { drift.push(`${k} ${t.toFixed(2)}`); break; } sampleClip(CLIPS[`gk_${k}t_M`], t, b); if (!mirrorPose(a).every((v, i) => Math.abs(v - b[i]) < 1e-3)) { skew.push(`${k} ${t.toFixed(2)}`); break; } }
    const end = n.k[n.k.length - 1], last = x.k[x.k.length - 1], left = Object.keys(CH).filter((c) => Math.abs(end[CH[c]] - last[CH[c]]) > 1e-3); if (left.length) drift.push(`${k} sonunda kalan ${left}`);
  }
  ok('iki elli kurtarışla aynı anlarda ayrılıyor, değiyor, iniyor', !drift.length, drift.join(', ')); ok('sol ve sağ tam ayna', !skew.length, skew.join(', '));
}

// ------------------------------------------------------------------ 2. real shots
interface Case { n: number; dist: number; z0: number; y: number; z: number; v: number; off: number }
/** one picture. `u` = seconds of the clip after the ball is there, `own` = he is still in the save he set off for, `one` = the simulation has one glove do it now, in the air, `grip` = the inside of each glove, `palm` = where that looks, `long` = where its fingers point, `axes` = left, up and ahead of his chest, `front` = the way he stands */
interface Shot { u: number; clip: string; own: boolean; one: boolean; J: Record<string, P>; end: Record<S, P>; grip: Record<S, P>; palm: Record<S, P>; long: Record<S, P>; axes: P[]; front: P; nose: P; brow: P; low: number }
/** `plan` = what he set off to do, `touch` = the picture in which he has just met the ball, at `point`; -1 = he has not */
interface Film { c: Case; kind: string; plan: string; out: string; M: boolean; hit: number; touch: number; point: P; shots: Shot[]; path: string }
/** `seen` = somebody looks on, `old` = with the pose of the save with both hands */
function film(c: Case, seen = true, old = false): Film {
  const kept: Record<string, (typeof CLIPS)[string]> = {}; if (old) for (const k of KINDS) for (const m of ['', '_M']) { const n = `gk_${k}t${m}`; kept[n] = CLIPS[n]; CLIPS[n] = CLIPS[`gk_${k}x${m}`]; }
  R = new Rng(500 + c.n); const D = new Rng(900 + c.n), t = (c.n & 1) as 0 | 1, s = new Sim({ half: 600, difficulty: 0.76, seed: 4000 + c.n, human: false }, [0.8, 0.8]), g = s.gk(t), by = s.mates(1 - t)[9], d = s.dir[t], b = s.ball, I = newInput(), v = new V3(), q = new THREE.Quaternion();
  for (const p of s.ps) p.off = p !== g && p !== by; s.setPhase('play'); s.set = null; s.now = 1; s.wet = (c.n >> 1) & 1; const L = hyp(c.dist, c.z0), o = Math.min(3.4, 0.9 + L * 0.1), A: any = seen ? new Actors(s, TEAM, TEAM) : null, a = A?.a[g.id];
  Object.assign(g, { x: d * ((c.dist / L) * o - F.HX), z: (c.z0 / L) * o + c.off, face: Math.atan2(d * (c.dist - (c.dist / L) * o), c.z0 * (1 - o / L)), react: D.range(0.1, 0.19), vz: 0 }); Object.assign(by, { x: d * (c.dist + 0.5 - F.HX), z: c.z0, cool: 2 }); s.putBall(d * (c.dist - F.HX), c.z0); b.last = by; b.lastTeam = by.team;
  if (A) { A.sync(true); for (let i = 0; i < 45; i++) { s.now -= DT; A.prev(); A.update(DT, 1, CAM, i * DT, 900); s.now += DT; } }      // he stands ready
  (s as any).launch(-d * F.HX, c.y, c.z, hyp(c.dist, c.z - c.z0) / c.v); s.sinceKick = 0; b.shot = { by, t: 0, on: false, fine: false, dist: c.dist, pen: false }; s.lastShot = { by, t: s.now };
  const f: Film = { c, kind: '', plan: '', out: '', M: false, hit: 0, touch: -1, point: [0, 0, 0], shots: [], path: '' }; let save: Save | null = null, over = 170;
  for (let i = 0; i < over; i++) {
    A?.prev(); s.step(DT, I); const k = g.save; if (k && !save) { save = k; Object.assign(f, { kind: k.kind, plan: k.out, hit: k.hit, M: g.clip.endsWith('_M') }); over = Math.min(over, i + Math.ceil((k.land + 0.5) * 60)); } if (save) f.out = save.out;
    for (const e of s.events) if (e.e === 'save' && f.touch < 0 && save) { f.touch = i; f.point = [save.x, save.y, save.z]; } s.events.length = 0; f.path += [b.x, b.y, b.z, g.x, g.z, g.face, g.state, s.rng.s].join() + ';'; if (!A) continue;
    A.update(DT, 1, CAM, i * DT, 900); const G: Rig = a.view.rig, r = a.view.root, co = Math.cos(r.rotation.y), si = Math.sin(r.rotation.y), clip = a.clip as string, at = (n: string, x = 0, y = 0, z = 0): P => { A.joint(a, G.idx[n], v, x, y, z); return [v.x, v.y, v.z]; }, way = (n: string, x: number, y: number, z: number): P => { v.set(x, y, z).applyQuaternion(q.copy(G.wq[G.idx[n]])); return [v.x * co + v.z * si, v.y, v.z * co - v.x * si]; };
    const both = (g: (n: string, m: number) => P): Record<S, P> => ({ L: g('handL', 1), R: g('handR', -1) });
    f.shots.push({ u: ONE.test(clip) ? a.ct - CLIPS[clip].hit : NaN, clip, own: g.state === 'dive' && !!k && k === save, one: g.state === 'dive' && k?.out === 'tip' && KINDS.includes(k.kind as Kind), J: Object.fromEntries(JOINTS.map((n) => [n, at(n)])), end: both((n, m) => at(n, 0.11 * m, -0.11)), grip: both((n, m) => at(n, 0.05 * m, -0.06)), palm: both((n, m) => way(n, -H * m, -H, 0)), long: both((n, m) => way(n, H * m, -H, 0)), axes: [way('chest', 1, 0, 0), way('chest', 0, 1, 0), way('chest', 0, 0, 1)], front: [si, 0, co], nose: at('head', 0, 0.074, 0.108), brow: at('head', 0, 0.15, 0.09), low: G.lowest(7) * r.scale.y });
  }
  Object.assign(CLIPS, kept); return f;
}
/** `cases` = one glove, with the time to fly as it is drawn; `quick` = the same in less than a quarter of a second, there only the contact counts; `turned` = one glove was the plan, and it came to something else; `rest` = everything else he does with a shot */
const cases: Case[] = [], bare: Film[] = [], quick: Case[] = [], turned: Case[] = [], rest: Case[] = [], count: Record<string, number> = {}; {
  const D = new Rng(47); for (let n = 10; n < 9000 && (cases.length < EACH * 4 || rest.length < 60); n++) {
    const c: Case = { n, dist: D.range(8, 24), z0: D.range(-12, 12), y: D.range(0.3, 2.6), z: D.range(-3.9, 3.9), v: D.range(17, 31), off: D.range(-0.5, 0.5) }, f = film(c, false); if (!f.kind) continue;
    if (f.plan !== 'tip' || !KINDS.includes(f.kind as Kind)) { if (rest.length < 60) rest.push(c); continue; } if (f.out !== 'tip' || f.touch < 0) { if (turned.length < 12) turned.push(c); continue; }
    if (f.hit < 0.25) { if (quick.length < 12) quick.push(c); continue; } const k = `${f.kind} ${f.M ? 'sağ' : 'sol'}`; if ((count[k] ?? 0) >= EACH) continue; count[k] = (count[k] ?? 0) + 1; cases.push(c); bare.push(f);
  }
}
const now = cases.map((c) => film(c)), was = cases.map((c) => film(c, true, true));
console.log(`\n2. ${cases.length} uçuş: ${Object.entries(count).map(([k, n]) => `${k} ${n}`).join(', ')}; kısa süreli ${quick.length}, son anda dönen ${turned.length}`);
ok('orta ve yüksek, iki yana, yeterince', KINDS.every((k) => ['sol', 'sağ'].every((m) => (count[`${k} ${m}`] ?? 0) >= Math.min(6, EACH))), `her birinden en çok ${EACH}`);

/** the glove that has to do it: the lower one, over his head the upper one. The other arm is the free one */
const other = (s: S): S => (s === 'L' ? 'R' : 'L'), near = (f: Film): S => (f.M ? 'R' : 'L'), lead = (f: Film): S => (f.kind === 'top' ? other(near(f)) : near(f)), free = (f: Film): S => other(lead(f)), falls = (f: Film) => LAND[f.kind as Kind] - CLIPS[`gk_${f.kind}t`].hit;
const at = (f: Film, u: number) => f.shots.reduce((m, q) => (Math.abs(q.u - u) < Math.abs(m.u - u) || Number.isNaN(m.u) ? q : m), f.shots[0]), during = (f: Film, a: number, b: number) => f.shots.filter((q) => q.u >= a && q.u <= b), bone = (q: Shot, a: string, b: string) => sub(q.J[b], q.J[a]);
const many = (a: Film[], g: (f: Film) => number, u = 0.5) => pick(a.map((f) => g(f)), u), share = (a: Film[], g: (f: Film) => boolean) => (100 * a.filter(g).length) / (a.length || 1), worst = (a: Film[], g: (f: Film) => number) => { const f = a.reduce((m, q) => (g(q) > g(m) ? q : m)); return `n=${f.c.n} ${f.kind} ${f.M ? 'sağ' : 'sol'}`; };
/** m of air between a glove and the ball in the picture in which they have met, as in tools/contacts.ts; below 0 = it touches */
const gap = (f: Film, s = lead(f)) => len(sub(f.shots[f.touch].grip[s], f.point)) - 0.05 - F.BALL;
const hands = (f: Film) => len(bone(at(f, 0), 'handL', 'handR')), /** degrees between his forearms, most of the way from the ball to the turf: they may pass each other once */ parted = (f: Film) => pick(during(f, -0.02, falls(f)).map((q) => angle(bone(q, 'foreL', 'handL'), bone(q, 'foreR', 'handR'))));
/** is there an arm between his face and whoever stands in front of him? In how many pictures around the ball, the same ones as in tools/vainflight.ts */
const hidden = (q: Shot) => SIDES.some((s) => ([[q.J['arm' + s], q.J['fore' + s]], [q.J['fore' + s], q.J['hand' + s]], [q.J['hand' + s], q.end[s]]] as [P, P][]).some(([a, b]) => { for (let i = 0; i <= 10; i++) for (const eye of [q.nose, q.brow]) { const o = sub(mix(a, b, i / 10), eye), on = dot(o, q.front); if (on > 0.02 && len(sub(o, mix([0, 0, 0], q.front, on))) < 0.08) return true; } return false; })), covers = (f: Film) => during(f, -0.1, 0.15).filter(hidden).length;
/** the arm at the ball in the picture in which they have met: m from shoulder to wrist, the share of its length that is, degrees its elbow is bent, and degrees the ball lies beside the way its palm looks */
const met = (f: Film) => f.shots[f.touch], span = (f: Film) => len(bone(met(f), 'arm' + lead(f), 'hand' + lead(f))), straight = (f: Film) => { const q = met(f), s = lead(f); return span(f) / (len(bone(q, 'arm' + s, 'fore' + s)) + len(bone(q, 'fore' + s, 'hand' + s))); }, elbow = (f: Film) => { const q = met(f), s = lead(f); return angle(bone(q, 'arm' + s, 'fore' + s), bone(q, 'fore' + s, 'hand' + s)); }, palmed = (f: Film) => angle(met(f).palm[lead(f)], sub(f.point, met(f).grip[lead(f)]));
/** m between two points as somebody in front of him sees them, and seen like that: his wrist and the ball from the joint of his head, and the nearest any of that arm comes to his nose and his brow around the contact, however far in front of them it is */
const seen = (q: Shot, a: P, b: P) => { const o = sub(a, b); return len(sub(o, mix([0, 0, 0], q.front, dot(o, q.front)))); }, wristOff = (f: Film) => seen(met(f), met(f).J['hand' + lead(f)], met(f).J.head), ballOff = (f: Film) => seen(met(f), f.point, met(f).J.head);
const toFace = (q: Shot, s: S) => Math.min(...([[q.J['arm' + s], q.J['fore' + s]], [q.J['fore' + s], q.J['hand' + s]], [q.J['hand' + s], q.end[s]]] as [P, P][]).flatMap(([a, b]) => Array.from({ length: 11 }, (_, i) => Math.min(...[q.nose, q.brow].map((eye) => seen(q, mix(a, b, i / 10), eye)))))), open = (f: Film) => Math.min(...during(f, -0.02, 0.08).map((q) => toFace(q, lead(f))));
/** m the free hand stands above its own shoulder at most; degrees its palm is from facing the turf, beyond 90 it faces the sky; m it has gone from the ball to the turf, seen from his chest */
const mast = (f: Film) => Math.max(...during(f, -0.1, falls(f)).map((q) => bone(q, 'arm' + free(f), 'hand' + free(f))[1])), sky = (f: Film, u: number) => angle(at(f, u).palm[free(f)], [0, -1, 0]), arm = (f: Film, u: number): P => { const q = at(f, u), v = bone(q, 'arm' + free(f), 'hand' + free(f)); return q.axes.map((x) => dot(v, x)) as P; }, stirs = (f: Film) => len(sub(arm(f, falls(f)), arm(f, 0)));
const thighs = (f: Film) => { const q = at(f, 0); return angle(bone(q, 'thighL', 'shinL'), bone(q, 'thighR', 'shinR')); }, /** how far the wrist at the ball is bent */ wrist = (f: Film, u: number) => { const q = at(f, u), s = lead(f); return angle(bone(q, 'fore' + s, 'hand' + s), q.long[s]); };

for (const k of KINDS) {
  const A = now.filter((f) => f.kind === k), B = was.filter((f) => f.kind === k); console.log(`\n  ${{ mid: 'ORTA: alttaki el', top: 'YÜKSEK: üstteki el' }[k]}  (eski -> yeni)`); if (!A.length) { ok('uçuş var', false); continue; }
  ok('eldiven topta, en açık', many(A, gap, 1) < Math.max(0.06, many(B, gap, 1) + 0.01), `${cm(many(B, gap, 1))} -> ${cm(many(A, gap, 1))}, ${worst(A, gap)}`); ok('doğru el, öteki topa uzak', A.every((f) => gap(f, free(f)) > gap(f) + 0.3), `en az ${cm(many(A, (f) => gap(f, free(f)) - gap(f), 0))} fark`);
  ok('eldiven topun içinde değil, en derin', many(A, gap, 0) > -0.03, `${cm(many(B, gap, 0))} -> ${cm(many(A, gap, 0))}`); ok('topa avucunun içiyle değiyor, avucun baktığı yönden en çok', many(A, palmed, 1) < 70, `${deg(many(B, palmed, 1))} -> ${deg(many(A, palmed, 1))}, ${worst(A, palmed)}`);
  ok('çelen kol uzanmış: boyunun payı, ortanca / en az', many(A, straight) > 0.92 && many(A, straight, 0) > 0.85 && many(A, straight) > many(B, straight) + 0.1, `%${(100 * many(B, straight)).toFixed(0)} -> %${(100 * many(A, straight)).toFixed(0)} / %${(100 * many(A, straight, 0)).toFixed(0)}, ${worst(A, (f) => -straight(f))}`); ok('omuzdan bileğe, ortanca', many(A, span) > 0.56 && many(A, span) < 0.64, `${cm(many(B, span))} -> ${cm(many(A, span))}, en az ${cm(many(A, span, 0))}`);
  ok('dirseği yine de hafif kırık, ortanca / en çok', many(A, elbow) > 8 && many(A, elbow) < 46 && many(A, elbow, 1) < 64, `${deg(many(B, elbow))} -> ${deg(many(A, elbow))} / ${deg(many(A, elbow, 1))}`); ok('önden bakınca bileği başından uzakta, en az', many(A, wristOff, 0) > 0.35, `${cm(many(B, wristOff, 0))} -> ${cm(many(A, wristOff, 0))}, ortanca ${cm(many(A, wristOff))}, ${worst(A, (f) => -wristOff(f))}`);
  ok('top da: kafa atar gibi durmuyor, en az', many(A, ballOff, 0) > 0.45, `${cm(many(B, ballOff, 0))} -> ${cm(many(A, ballOff, 0))}`); ok('temasta o kol yüzünün yanından geçiyor, en yakın', many(A, open, 0) > 0.08, `${cm(many(B, open, 0))} -> ${cm(many(A, open, 0))}, ${worst(A, (f) => -open(f))}`);
  ok('bileği topu itiyor: temastan sonra düzeliyor, ortanca', many(A, (f) => wrist(f, 0) - wrist(f, 0.12)) > 15, `${deg(many(A, (f) => wrist(f, 0)))} -> ${deg(many(A, (f) => wrist(f, 0.12)))}`);
  ok('eller ayrı yerde, ortanca / en az', many(A, hands) > 0.7 && many(A, hands, 0) > 0.5 && many(A, hands) > many(B, hands) + 0.2, `${cm(many(B, hands))} -> ${cm(many(A, hands))} / ${cm(many(A, hands, 0))}`);
  ok('yere kadar ön kollar paralel değil, ortanca', many(A, parted) > 30 && many(A, parted) > many(B, parted) + 5,`${deg(many(B, parted))} -> ${deg(many(A, parted))}`);
  ok('yüzünün önünde kol yok: uçuşların payı', share(A, (f) => covers(f) > 1) < 20 && share(A, (f) => covers(f) > 1) <= share(B, (f) => covers(f) > 1), `${share(B, (f) => covers(f) > 1).toFixed(0)}% -> ${share(A, (f) => covers(f) > 1).toFixed(0)}%, ${worst(A, covers)}`);
  ok('boştaki kol göğe dikilmiyor: el omzunun üstünde, en çok', many(A, mast, 1) < 0.35, `${cm(many(B, mast, 1))} -> ${cm(many(A, mast, 1))}, ${worst(A, mast)}`); ok('boştaki avuç yere bakıyor, temasta / inişte ortanca', many(A, (f) => sky(f, 0)) < 80 && many(A, (f) => sky(f, falls(f))) < 80, `${deg(many(A, (f) => sky(f, 0)))} / ${deg(many(A, (f) => sky(f, falls(f))))}`);
  ok('boştaki kol donuk değil: inişe kadar gittiği yol, ortanca', many(A, stirs) > 0.25 && many(A, stirs) > many(B, stirs) + 0.1, `${cm(many(B, stirs))} -> ${cm(many(A, stirs))}`); ok('bacaklar bitişik değil: uyluklar arası, ortanca', many(A, thighs) > 60 && many(A, thighs) > many(B, thighs) + 5, `${deg(many(B, thighs))} -> ${deg(many(A, thighs))}`);
}

console.log('\n  Hareket ve zemin');
{ const a = quick.map((c) => film(c)), b = quick.map((c) => film(c, true, true)); if (a.length) ok('kısa sürede de eldiven topta, en açık', many(a, gap, 1) < Math.max(0.06, many(b, gap, 1) + 0.02), `${cm(many(b, gap, 1))} -> ${cm(many(a, gap, 1))}, ${worst(a, gap)}`); else console.log('  bilgi: kısa süreli tek elli uçuş çıkmadı'); }
{ const pace = (f: Film) => { let m = 0; f.shots.forEach((q, i) => { const p = f.shots[i - 1]; if (p && q.u > -0.25 && q.u < falls(f) + 0.15) for (const n of JOINTS) m = Math.max(m, len(sub(sub(q.J[n], q.J.hips), sub(p.J[n], p.J.hips))) / DT); }); return m; }; ok('hiçbir eklem sıçramıyor, en hızlısı', many(now, pace, 1) < Math.max(24, many(was, pace, 1) + 1), `${many(was, pace, 1).toFixed(1)} -> ${many(now, pace, 1).toFixed(1)} m/s, ${worst(now, pace)}`); }
{ const deep = (f: Film) => Math.max(0, ...during(f, -0.3, falls(f) + 0.15).map((q) => -q.low)); ok('çime eskisinden derine girmiyor, %90 / en kötü', many(now, deep, 0.9) < Math.max(0.04, many(was, deep, 0.9) + 0.01) && many(now, deep, 1) < Math.max(0.1, many(was, deep, 1) + 0.02), `${cm(many(was, deep, 0.9))} / ${cm(many(was, deep, 1))} -> ${cm(many(now, deep, 0.9))} / ${cm(many(now, deep, 1))}, ${worst(now, deep)}`); }
{ // his body against the very same flight as it was: along the turf, away from the ball. Up and down it is the jump that is another one
  const back = now.map((f, i) => f.shots.map((q, k): P => { const a = q.J.hips, b = was[i].shots[k].J.hips; return [a[0] - b[0], 0, a[2] - b[2]]; })), of = (g: (f: Film, d: P[], i: number) => number) => now.map((f, i) => g(f, back[i], i)), fast = of((_, d) => Math.max(0, ...d.slice(1).map((v, k) => len(sub(v, d[k])) / DT))), late = of((f, d) => len(d[f.shots.indexOf(at(f, falls(f) + 0.3))]));
  const away = of((f, d, i) => { const h = was[i].shots[f.touch].J.hips, to: P = [f.point[0] - h[0], 0, f.point[2] - h[2]]; return -dot(d[f.touch], to) / (len(to) || 1); }); ok('temasta gövdesi topun uzağında, ortanca / en çok', pick(away) > 0.12 && pick(away, 1) < 0.75, `${cm(pick(away))} / ${cm(pick(away, 1))}`);
  ok('oraya kademeli gidip geliyor: en hızlısı, inince kalan', pick(fast, 1) < 4.5 && pick(late, 1) < 0.15, `${pick(fast, 1).toFixed(1)} m/s, ${cm(pick(late, 1))}`);
}

// ------------------------------------------------------------------ 3. the match, and everybody else
console.log('\n3. Oyuna ve öteki kurtarışlara dokunmuyor');
ok('top, kaleci ve rastgele sayılar çizimle ve çizimsiz aynı', now.every((f, i) => f.path === bare[i].path) && was.every((f, i) => f.path === bare[i].path), `${now.length} uçuş`); ok('tek elle çelinen her uçuş baştan sona böyle', now.every((f) => f.shots.every((q) => !q.one || ONE.test(q.clip))));
{ const all = rest.map((c) => film(c)), wrong = all.filter((f) => f.shots.some((q) => ONE.test(q.clip) && !q.one /* the rebound may well be one for a single glove */)), kinds: Record<string, number> = {}; for (const f of all) kinds[`${f.kind}:${f.plan}`] = (kinds[`${f.kind}:${f.plan}`] ?? 0) + 1; ok('iki elli, alçak, ayakta ve boşa giden hiç böyle çizilmiyor', all.length >= 60 && !wrong.length, `${wrong.length} yanlış; ${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(', ')}`); }
{ const all = turned.map((c) => film(c)); if (all.length) ok('son anda dönen topta da başladığı elle bitiriyor', all.every((f) => f.shots.every((q) => !q.own || ONE.test(q.clip))), `${all.length} uçuş`); else console.log('  bilgi: son anda dönen tek elli uçuş çıkmadı'); }
console.log(bad ? `\n${bad} HATA, ${((Date.now() - T0) / 1000).toFixed(0)} s` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
