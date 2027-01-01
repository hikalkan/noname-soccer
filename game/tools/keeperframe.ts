// node --experimental-transform-types tools/keeperframe.ts - gol anındaki "net" kamerası, uçan kaleciyle: topu, başını, uzanan eldivenini ve gövdesini aynı resimde tutuyor mu. netcam.ts ve goalframe.ts'nin yanında durur, onların yerine geçmez
// 1. örnek: iki kale, iki köşe, yerden üst direğe, sert ve yavaş, aşırtma; yalnız kalecinin gerçekten uçtuğu goller sayılır, app.ts'nin saatiyle ve gerçek iskeletle
// 2. birlikte: ilk karede ve ilk 0,45 sn boyunca beşi de resimde mi; önlerinde oyuncu ya da direk var mı; kaleci ne kadar büyük; yandan ya da önden mi görülüyor
// 3. iniş: 0,45 sn'den planın sonuna kadar, kaleci yere inerken de top, baş, gövde ve iki eldiven resimde mi; son karede eksik olan
// 4. hareket: top hep resimde mi, dönüş yumuşak mı, açı sabit mi, kaleci bir anda kayboluyor mu
// 5. uçmayan kalecide eski yer, iki koşuda aynı yol, kare hızından bağımsız, yalnız bakar
// 6. önde yakalanan: kaleci çizgisinden 5,5 m çıkmışken 12 m'den gol; 2. ve 3. bölümün sınırlarıyla. Bir sınır aşılırsa çıkış kodu 1
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import type { Clock } from '../src/game/actors.ts';
import { clamp, DEG, hypot, lerp, Rng } from '../src/core/math.ts';
import { Director } from '../src/game/director.ts';
import { F } from '../src/game/field.ts';
import { BIG } from '../src/game/gait.ts';
import { tell } from '../src/game/goalbeat.ts';
import { Show } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const T0 = Date.now(), DT = 1 / 60, W = globalThis as any, IDLE = newInput(), CAM = new THREE.PerspectiveCamera(), V = THREE.Vector3; type V = THREE.Vector3; let dice = new Rng(1), bad = 0; Math.random = () => dice.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? '✓' : '✗ HATA'} ${name}  ${note}`); }, at = (a: number[], k: number) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * k)] ?? 0, mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), pc = (x: number) => `%${(100 * x).toFixed(1)}`;

// ------------------------------------------------------------------ real bones without skin, as in netcam.ts
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; W.window = W;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors, blow, pass } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} };

// ------------------------------------------------------------------ what stands before something, as in netcam.ts
const d1 = new V(), d2 = new V(), d3 = new V();
/** how near the straight way from e to p comes to the limb a-b */
const gap = (e: V, p: V, a: V, b: V) => { d1.subVectors(p, e); d2.subVectors(b, a); d3.subVectors(e, a); const A = d1.dot(d1), E = d2.dot(d2), B = d1.dot(d2), c = d1.dot(d3), f = d2.dot(d3), n = A * E - B * B; let s = E < 1e-9 ? clamp(-c / A, 0, 1) : n > 1e-9 ? clamp((B * f - c * E) / n, 0, 1) : 0, t = E < 1e-9 ? 0 : (B * s + f) / E; if (t < 0 || t > 1) { t = clamp(t, 0, 1); s = clamp((B * t - c) / A, 0, 1); } return d3.addScaledVector(d1, s).addScaledVector(d2, -t).length(); };
const ARMS = ['L', 'R'].flatMap((s) => ([['arm', 'fore', 0.05], ['fore', 'hand', 0.04]] as [string, string, number][]).map(([a, b, r]): [string, string, number] => [a + s, b + s, r]));
const LIMB: [string, string, number][] = [['hips', 'chest', 0.15], ['chest', 'neck', 0.12], ['armL', 'armR', 0.09], ['head', 'head', 0.115], ...ARMS, ...['L', 'R'].flatMap((s) => ([['thigh', 'shin', 0.085], ['shin', 'foot', 0.055], ['foot', 'toe', 0.04]] as [string, string, number][]).map(([a, b, r]): [string, string, number] => [a + s, b + s, r]))];
type Limbs = [V, V, number][];
const limbs = (A: any, a: any, which = LIMB): Limbs => { const I = a.view.rig.idx, J = (n: string): V => A.joint(a, I[n], new V(), 0, n === 'head' ? 0.1 : 0); return which.map(([p, q, r]) => [J(p), J(q), r * BIG]); };
const wood = (s: number): Limbs => { const X = s * F.HX, p = (y: number, z: number) => new V(X, y, z); return [[p(0, -F.GW), p(F.GH, -F.GW), F.POST], [p(0, F.GW), p(F.GH, F.GW), F.POST], [p(F.GH, -F.GW), p(F.GH, F.GW), F.POST]]; };
const covers = (e: V, p: V, L: Limbs) => L.some(([a, b, r]) => gap(e, p, a, b) < r);

// ------------------------------------------------------------------ one goal, seen through every window at once
/** together = how many of these goals have to show all five of them in the first picture, share; late = in how many of the pictures after HOLD all of them and his other glove have to be there; seats = for how many flights there has to be a place, share */
const VIEWS: [name: string, aspect: number, together: number, late: number, seats: number][] = [['4:3', 4 / 3, 0.85, 0.95, 0.5], ['16:9', 16 / 9, 0.85, 0.95, 0.5], ['21:9', 21 / 9, 0.85, 0.95, 0.5], ['9:16', 9 / 16, 0.6, 0.9, 0.25]], HOLD = 0.45, END = 1.36, HERO = new Show(false, false).leaves, PARTS = ['top', 'baş', 'eldiven', 'göğüs', 'kalça'], WHOLE = [...PARTS, 'öbür eldiven'];
interface Shot { y: number; z: number; v: number; dist: number; from: number; end: 1 | -1; keeper: 'uçar' | 'önde' | 'çıkmış' | 'yerde' }
interface Look {
  shot: string; q: Shot; view: number; /** the place was chosen for his flight */ air: boolean; /** what is missing in the first picture */ gone: string[]; /** share of the pictures up to HOLD with all five in it, with nobody and no post before head, chest and glove, with nothing before the ball, and with his own arms before his head */ all: number; open: number; ball: number; arms: number;
  /** his length in the first picture as a share of the short side, how square to it he is seen, 0..1, and how far his chest looks to the lens, -1..1 */ size: number; broad: number; front: number; /** the outermost edge of the ball in the whole shot */ edge: number; /** share of the pictures after HOLD in which his hips are still to be seen, in which nothing of WHOLE is missing, and in which both boots are there as well */ stays: number; late: number; boots: number; /** what is missing in the last picture: by then he is down */ lost: string[]; fov: number; turn: number[]; jerk: number[]; back: number; zoom: number; place: string;
}
let LOOKS: Look[] = [], drift: number[] = [], touched = 0;
const state = (S: Sim) => JSON.stringify([S.ball.x, S.ball.y, S.ball.z, S.ball.vx, S.ball.vy, S.ball.vz, S.rng.s, S.phase, S.score, S.events.length, S.ps.map((p) => [p.x, p.z, p.state, p.t])]);

function film(S: Sim, A: any, q: Shot, shot: string): string {
  const luck = dice; dice = new Rng(9); const s = q.end, foe = S.gk(S.dir[0] === s ? 1 : 0).id, told = tell(S, HERO), C: Clock = { acc: 0, ts: 1, due: DT, ...told }, frame = wood(s), K = A.a[foe], I = K.view.rig.idx, J = (n: string, y = 0, z = 0): V => A.joint(K, I[n], new V(), 0, y, z); let way = '', hand = '';
  const director = (aspect: number) => { const cam = new THREE.PerspectiveCamera(40, aspect, 0.1, 300), D = new Director({ cam, post: { setDof() {} }, focusShadows() {} } as any, A); D.goalX = s * F.HX; D.gz = S.ball.z; D.beat = told.curve; D.cut('net'); return { cam, D }; };
  const eyes = VIEWS.map(([, aspect], view) => { const look: Look = { shot, q, view, air: false, gone: [], all: 0, open: 0, ball: 0, arms: 0, size: 0, broad: 0, front: 0, edge: 0, stays: 0, late: 0, boots: 0, lost: [], fov: 0, turn: [], jerk: [], back: 0, zoom: 0, place: '' }; LOOKS.push(look); return { ...director(aspect), look, held: 0, later: 0, dir: new V(), was: new V(), w: -1, yaw: 0, sign: 0, fov: 0 }; }), half = director(16 / 9);
  for (let n = 0; n * DT < END; n++) {
    const time = n * DT; let sdt = n ? pass(C, DT) : 0; C.acc += sdt; while (C.acc >= DT) { C.acc -= DT; const was = C.stop; A.prev(); S.step(DT, IDLE); S.events.length = 0; sdt -= blow(C, was); } A.update(sdt, C.acc * 60, CAM, time, 900);
    const hips = J('hips'), chest = J('chest'); if (!n) hand = J('handL').distanceTo(hips) > J('handR').distanceTo(hips) ? 'handL' : 'handR';
    const ball: V = A.ball, head = J('head', 0.1), glove = J(hand), five = [ball, J('head', 0.2), glove, chest, hips], whole = [...five, J(hand === 'handL' ? 'handR' : 'handL')], boots = [J('footL'), J('footR')], front = J('chest', 0, 1).sub(chest).normalize(), along = glove.clone().sub(hips).normalize(), ends = ['head', 'handL', 'handR', 'hips', 'footL', 'footR'].map((n) => J(n)), own = limbs(A, K), arms = limbs(A, K, ARMS);
    const others = A.a.filter((a: any) => a !== K && a.view.root.visible && s * a.view.root.position.x > F.HX - 18).map((a: any) => ({ L: limbs(A, a), x: a.view.root.position.x, z: a.view.root.position.z }));
    for (const e of eyes) {
      const { cam, D, look } = e, was = state(S); D.update(DT, S, time, C.ts); if (state(S) !== was) touched++; const eye = cam.position, see = (p: V) => p.clone().project(cam), inside = (p: V) => { const m = see(p); return m.z < 1 && Math.abs(m.x) < 0.97 && Math.abs(m.y) < 0.97; }, aspect = cam.aspect;
      const m = see(ball), r = (F.BALL * cam.projectionMatrix.elements[5]) / ball.distanceTo(eye); if (!Number.isFinite(m.x + m.y)) throw Error('kamera sayı değil: ' + shot); look.edge = Math.max(look.edge, m.z > 1 ? 9 : Math.max(Math.abs(m.x) + r / aspect, Math.abs(m.y) + r));
      if (!n) {
        const to = eye.clone().sub(chest).normalize(), flat = ends.map((p) => { const c = see(p); return [(c.x * aspect) / 2, c.y / 2]; }); look.air = !!(D as any).net.air; look.fov = cam.fov; look.gone = PARTS.filter((_, i) => !inside(five[i])); look.front = front.dot(to); look.broad = along.cross(eye.clone().sub(hips).normalize()).length();
        look.size = Math.max(...flat.flatMap(([x, y]) => flat.map(([X, Y]) => hypot(x - X, y - Y)))) / Math.min(1, aspect); look.place = `x ${(s * eye.x - F.HX).toFixed(1)} y ${eye.y.toFixed(1)} z ${eye.z.toFixed(1)} açı ${Math.round(cam.fov)}`; along.copy(glove).sub(hips).normalize();
      }
      if (time < HOLD) {
        const near = others.filter((b: any) => hypot(b.x - eye.x, b.z - eye.z) >= 1.6).map((b: any) => b.L as Limbs); e.held++; if (five.every(inside)) look.all++;
        if (![head, chest, glove].some((p) => covers(eye, p, frame) || near.some((L: Limbs) => covers(eye, p, L)))) look.open++; if (!covers(eye, ball, frame) && !covers(eye, ball, own) && !near.some((L: Limbs) => covers(eye, ball, L))) look.ball++; if (covers(eye, head, arms)) look.arms++;
      } else { e.later++; look.lost = WHOLE.filter((_, i) => !inside(whole[i])); if (inside(hips)) look.stays++; if (!look.lost.length) { look.late++; if (boots.every(inside)) look.boots++; } }
      cam.getWorldDirection(e.dir); const yaw = Math.atan2(e.dir.x, e.dir.z); if (n) { const w = Math.acos(clamp(e.dir.dot(e.was), -1, 1)) / DEG / DT, d = (yaw - e.yaw) / DEG / DT; look.turn.push(w); if (e.w >= 0) look.jerk.push(Math.abs(w - e.w)); e.w = w; if (Math.abs(d) > 4) { if (e.sign * d < 0) look.back++; e.sign = d; } look.zoom = Math.max(look.zoom, Math.abs(cam.fov - e.fov)); } e.yaw = yaw; e.fov = cam.fov; e.was.copy(e.dir); way += [...eye.toArray(), ...e.dir.toArray()].join() + ';';
    }
    if (n % 2 === 0) { half.D.update(n ? DT * 2 : DT, S, time, C.ts); const one = eyes[1]; drift.push(half.cam.position.distanceTo(one.cam.position), ((half.D as any).L as V).distanceTo((one.D as any).L)); }
  }
  for (const { look, held, later } of eyes) { look.all /= held; look.open /= held; look.ball /= held; look.arms /= held; look.stays /= later; look.late /= later; look.boots /= later; } dice = luck; return way;
}

/** the same shot until it goes in past a keeper who flies: he may hold it, or stay on his feet. Returns the way of all the lenses, '' = that never happened */
function shoot(q: Shot, n: number): string {
  for (let go = 0; go < 8; go++) {
    dice = new Rng(300 + n); const S = new Sim({ half: 600, difficulty: 0.76, seed: 900 + n + go * 1009, human: false, style: STYLES[1 + (n % 4)] }, [0.8, 0.8]), t = (n % 2) as 0 | 1, d = q.end, X = d * F.HX, R = new Rng(50 + n); S.dir = t === 0 ? [d, -d] : [-d, d]; const g = S.gk(1 - t), by = S.ps[t * 11 + 9], b = S.ball;
    for (const p of S.ps) { if (!p.idx || p === by) continue; p.x = X - d * (3 + R.next() * 14); p.z = (R.next() - 0.5) * 24; const u = clamp((p.x - (X - d * q.dist)) / (d * q.dist), 0, 1), w = p.z - lerp(q.from, q.z, u); if (Math.abs(w) < 1.6) p.z += Math.sign(w || 1) * 1.8; p.off = p.idx > 6; p.face = Math.atan2(X - p.x, -p.z); }
    S.setPhase('play'); S.set = null; S.tick = 4; S.now = S.sinceKick = 0.05; by.off = false; by.x = X - d * q.dist; by.z = q.from; by.face = Math.atan2(X - by.x, q.z - q.from); by.cool = 1; g.x = X - d * (q.keeper === 'önde' ? 3.5 : q.keeper === 'çıkmış' ? 5.5 : 1.2); g.z = clamp(q.z * 0.1, -0.6, 0.6); g.face = (-Math.PI / 2) * d; if (q.keeper === 'yerde') Object.assign(g, { state: 'down', clip: 'stumble', t: 0, lock: 1.6 });
    Object.assign(b, { owner: null, x: by.x + d * 0.5, y: F.BALL, z: q.from, last: by, lastTeam: t }); (S as any).launch(X, q.y, q.z, (q.dist - 0.5) / q.v); b.shot = { by, t: 0, on: true, fine: false, dist: q.dist, pen: false }; g.react = 0.12 + 0.03 * (go % 4); const A = new Actors(S, TEAM, TEAM); A.sync(true);
    for (let i = 0; i < 200; i++) {
      A.prev(); S.step(DT, IDLE); A.update(DT, 1, CAM, i * DT, 900); const goal = S.events.some((e) => e.e === 'goal'); S.events.length = 0;
      if (goal) { const I = A.a[g.id].view.rig.idx, up = (A as any).joint(A.a[g.id], I.head, new V()), hips = (A as any).joint(A.a[g.id], I.hips, new V()), flies = g.state === 'dive' && !!g.save && ['low', 'mid', 'top'].includes(g.save.kind) && g.t <= g.save.land && up.y - hips.y < 0.7 * up.distanceTo(hips); if (!flies && q.keeper !== 'yerde') break; return film(S, A, q, `kale ${d > 0 ? 'sağ' : 'sol'}, ${q.y} m, ${q.z} yana, ${q.v} m/s, ${q.dist} m'den, kaleci ${q.keeper}${g.save ? ' ' + g.save.kind : ''}`); }
      if (S.phase !== 'play' || (b.owner && !b.owner.idx)) break;
    }
  }
  return '';
}

// ------------------------------------------------------------------
// both goals, both corners, every height and pace, and over a keeper who has come out
const SHOTS: Shot[] = []; for (const end of [1, -1] as const) {
  for (const y of [0.2, 0.7, 1.2, 1.7, 2.15]) for (const z of [-3.5, -2.6, 2.6, 3.5]) for (const v of [15, 21, 27]) { const i = SHOTS.length; SHOTS.push({ y, z, v, dist: [11, 15, 20][i % 3], from: [-8, 0, 8][(i >> 1) % 3], end, keeper: 'uçar' }); }
  for (const y of [1.5, 2.1]) for (const z of [-3, -2.2, 2.2, 3]) SHOTS.push({ y, z, v: 12, dist: 15, from: 0, end, keeper: 'önde' });
}
const flown: number[] = [], ways = new Map<number, string>(); SHOTS.forEach((q, n) => { const way = shoot(q, n); if (way) { flown.push(n); ways.set(n, way); } });
const FLIGHTS = LOOKS, DRIFT = drift, of = (v: number, air = false) => FLIGHTS.filter((l) => l.view === v && (!air || l.air)), Q = flown.map((n) => SHOTS[n]), count = (f: (q: Shot) => boolean) => Q.filter(f).length;
console.log(`\n1. ÖRNEK  ${SHOTS.length} şuttan ${flown.length} tanesi uçan kalecinin yanından gol`); ok('iki kale, iki köşe, alçak ve yüksek', flown.length >= 50 && Math.min(count((q) => q.end > 0), count((q) => q.end < 0), count((q) => q.z > 0), count((q) => q.z < 0)) >= 15 && Math.min(count((q) => q.y < 1), count((q) => q.y > 1.5)) >= 10, `sağ kale ${count((q) => q.end > 0)}, sol kale ${count((q) => q.end < 0)}, alçak ${count((q) => q.y < 1)}, yüksek ${count((q) => q.y > 1.5)}, aşırtma ${count((q) => q.keeper === 'önde')}`);

console.log('\n2. BİRLİKTE (top, baş, eldiven, göğüs, kalça; ilk kare ve ilk 0,45 sn)');
VIEWS.forEach(([name, , least], v) => {
  const L = of(v), A = of(v, true), first = L.filter((l) => !l.gone.length).length / L.length; ok(`${name.padEnd(5)} ilk karede beşi de resimde`, first >= least, `${pc(first)}, ilk 0,45 sn ${pc(mean(L.map((l) => l.all)))}, uçuş için yer bulunan ${pc(A.length / L.length)}`);
  ok(`${name.padEnd(5)} yer bulunduysa hiçbiri kesilmez`, A.length > 0 && A.every((l) => !l.gone.length && l.all === 1), `${A.filter((l) => l.gone.length || l.all < 1).length} / ${A.length}`);
  ok(`${name.padEnd(5)} önleri açık`, mean(A.map((l) => l.open)) > 0.95 && mean(A.map((l) => l.ball)) > 0.9, `kaleci ${pc(mean(A.map((l) => l.open)))}, top ${pc(mean(A.map((l) => l.ball)))}, kendi kolu başının önünde ${pc(mean(A.map((l) => l.arms)))}`);
  ok(`${name.padEnd(5)} yeterince büyük, yandan ya da önden`, at(A.map((l) => l.size), 0.5) > 0.3 && Math.min(...A.map((l) => l.size)) > 0.15 && at(A.map((l) => l.broad), 0.5) > 0.8 && at(A.map((l) => l.front), 0.05) > 0, `boyu kısa kenarın ortanca ${pc(at(A.map((l) => l.size), 0.5))}, en az ${pc(Math.min(...A.map((l) => l.size)))}; yandan ${at(A.map((l) => l.broad), 0.5).toFixed(2)}, göğsü ${at(A.map((l) => l.front), 0.5).toFixed(2)}, en az ${Math.min(...A.map((l) => l.front)).toFixed(2)}`);
});
ok('16:9, kendi kolu başını çoğu zaman örtmez', mean(of(1, true).map((l) => l.arms)) < 0.35, pc(mean(of(1, true).map((l) => l.arms))));
{ const L = of(1).filter((l) => l.q.end < 0 && Math.abs(l.q.z) > 3), n = L.filter((l) => !l.gone.length).length; ok('sol kalede köşeye giden goller, 16:9', L.length > 0 && n >= L.length * 0.8, `${n} / ${L.length}`); }
{ const L = FLIGHTS.filter((l) => l.gone.length && l.view < 3); if (L.length) console.log('    eksik kalanlar\n' + L.slice(0, 10).map((l) => `      ${VIEWS[l.view][0]} ${l.shot}: ${l.gone.join(', ')} yok (${l.air ? 'uçuş' : 'eski'} yeri, ${l.place})`).join('\n')); }

console.log(`\n3. İNİŞ (top, baş, iki eldiven, göğüs, kalça; ${HOLD} sn'den planın sonuna)`);
VIEWS.forEach(([name, , , late, seats], v) => {
  const L = of(v), A = of(v, true), share = mean(A.map((l) => l.late)), down = A.filter((l) => !l.lost.length).length / (A.length || 1), worst = [...A].sort((a, b) => a.late - b.late)[0];
  ok(`${name.padEnd(5)} yere inene kadar hepsi resimde`, share >= late && worst?.late >= 0.5, `karelerin ${pc(share)}, ayaklarla ${pc(mean(A.map((l) => l.boots)))}, en kötü golde ${pc(worst?.late ?? 0)}; eski yerdekilerle birlikte ${pc(mean(L.map((l) => l.late)))}`);
  ok(`${name.padEnd(5)} son karede de`, down >= 0.9, `gollerin ${pc(down)}`); ok(`${name.padEnd(5)} uçuş için yer bulunuyor`, A.length >= L.length * seats, `${A.length} / ${L.length}, açı ortanca ${at(A.map((l) => l.fov), 0.5).toFixed(0)}, en çok ${at(A.map((l) => l.fov), 1).toFixed(0)} derece`);
});
{ const L = FLIGHTS.filter((l) => l.air && l.late < 1).sort((a, b) => a.late - b.late); if (L.length) console.log('    geç eksilenler\n' + L.slice(0, 10).map((l) => `      ${VIEWS[l.view][0]} ${l.shot}: karelerin ${pc(l.late)}, son karede ${l.lost.join(', ') || 'hiçbiri'} yok (${l.place})`).join('\n')); }

console.log('\n4. HAREKET'); { const all = FLIGHTS.flatMap((l) => l.turn), J = FLIGHTS.flatMap((l) => l.jerk), A = FLIGHTS.filter((l) => l.air), w = [...FLIGHTS].sort((a, b) => b.edge - a.edge)[0], twice = FLIGHTS.filter((l) => l.back > 1).length;
  ok('top bütün planda resimde', w.edge < 0.95, `kenara en çok ${pc(w.edge)} (${VIEWS[w.view][0]}, ${w.shot})`); ok('gözün izleyebileceği hızda döner', at(all, 1) < 75, `en çok ${at(all, 1).toFixed(0)} derece/sn`); ok('sarsmaz', at(J, 0.999) < 12, `kareler arası fark binde 999 ${at(J, 0.999).toFixed(1)} derece/sn`); ok('gidip gelmez', twice <= FLIGHTS.length * 0.02, `${twice} / ${FLIGHTS.length}`);
  ok('açı bütün plan boyunca aynı', FLIGHTS.every((l) => l.zoom < 1e-6)); ok('top ağdayken kaleci kaybolmaz', mean(A.map((l) => l.stays)) > 0.8, `sonraki karelerin ${pc(mean(A.map((l) => l.stays)))}`); }

console.log('\n5. SINIRLAR'); ok('30 ve 60 kare/sn aynı yolu izler', at(DRIFT, 1) < 0.35, `en çok ${(100 * at(DRIFT, 1)).toFixed(0)} cm`); ok('yalnız bakar: top, oyuncular ve zar aynı kalır', touched === 0, `${touched}`);
LOOKS = []; drift = []; { const some = flown.filter((_, i) => i % 12 === 0); ok('iki koşuda aynı yol', some.length > 0 && some.every((n) => shoot(SHOTS[n], n) === ways.get(n)), `${some.length} gol`); }
LOOKS = []; drift = []; { for (let i = 0; i < 8; i++) shoot({ y: [0.3, 1, 1.6, 2.1][i % 4], z: i & 1 ? 2.8 : -2.8, v: 20, dist: 12, from: 0, end: i & 2 ? 1 : -1, keeper: 'yerde' }, 500 + i); ok('uçmayan kalecide eski yer', LOOKS.length > 0 && LOOKS.every((l) => !l.air), `${LOOKS.length} çekim`); }

console.log("\n6. ÖNDE YAKALANAN (kaleci çizgisinden 5,5 m önde, 12 m'den)"); LOOKS = []; drift = []; { let n = 0, goals = 0; for (const end of [1, -1] as const) for (const y of [0.25, 0.8, 1.4]) for (const z of [-3.4, -2.4, 2.4, 3.4]) for (const v of [19, 26]) if (shoot({ y, z, v, dist: 12, from: 0, end, keeper: 'çıkmış' }, 700 + n++)) goals++;
  ok('yeterince örnek', goals >= 6, `${n} şuttan ${goals} gol`); VIEWS.forEach(([name, , , late, seats], v) => {
    const L = LOOKS.filter((l) => l.view === v), A = L.filter((l) => l.air); ok(`${name.padEnd(5)} uçuş için yer bulunuyor`, A.length > 0 && A.length >= L.length * seats, `${A.length} / ${L.length}`);
    ok(`${name.padEnd(5)} yere inene kadar hepsi resimde, büyük ve önden`, A.length > 0 && A.every((l) => !l.gone.length && l.all === 1 && l.front > 0) && mean(A.map((l) => l.late)) >= late && at(A.map((l) => l.size), 0.5) > 0.3, `karelerin ${pc(mean(A.map((l) => l.late)))}, ayaklarla ${pc(mean(A.map((l) => l.boots)))}, boyu ortanca ${pc(at(A.map((l) => l.size), 0.5))}, göğsü en az ${Math.min(...A.map((l) => l.front)).toFixed(2)}`);
  });
  const old = LOOKS.filter((l) => !l.air); if (old.length) console.log('    eski yerde kalanlar\n' + old.slice(0, 10).map((l) => `      ${VIEWS[l.view][0]} ${l.shot} (${l.place})`).join('\n')); }
console.log(`\n${bad ? bad + ' HATA' : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exitCode = bad ? 1 : 0;
