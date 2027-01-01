// node --experimental-transform-types tools/netcam.ts - gol anındaki "net" kamerası, app.ts'nin saatiyle, gerçek iskeletlerle: maçlardan gelen goller ve kalenin her yerine atılanlar. Top resimde mi, arkasında ışıklı reklam var mı, önünde biri ya da direk var mı, ne kadar büyük; kamera yumuşak mı; pencere, uzaklık ayarı ve kare hızı. ÖNCE = eski kamera aynı gollerde. Aynı tohumla hep aynı sonuç
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import type { Clock } from '../src/game/actors.ts';
import { clamp, DEG, hypot, lerp, Rng, smooth } from '../src/core/math.ts';
import { Director } from '../src/game/director.ts';
import { F } from '../src/game/field.ts';
import { widen } from '../src/game/follow.ts';
import { BIG } from '../src/game/gait.ts';
import { tell } from '../src/game/goalbeat.ts';
import { Party, Show } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Ev, type Input, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const T0 = Date.now(), DT = 1 / 60, G = globalThis as any, V = THREE.Vector3; type V = THREE.Vector3; let dice = new Rng(1), bad = 0; Math.random = () => dice.next();
const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); }, r1 = (x: number) => +x.toFixed(1), at = (a: number[], k: number) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * k)] ?? 0, mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1);

// ------------------------------------------------------------------ the real Actors with real bones, only skin and canvas are left out (as in contacts.ts)
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors, blow, pass } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} };

// ------------------------------------------------------------------ what is behind the ball and what is in front of it
/** the lit boards where stadium.ts really puts them: its own line is read, so whoever moves them hears of it here */
const SRC = readFileSync(new URL('../src/render/stadium.ts', import.meta.url), 'utf8'), LINE = (re: RegExp) => { const m = SRC.match(re); if (!m) throw Error('stadium.ts: reklam hattı bulunamadı ' + re); return m[1]; };
const TOP = +LINE(/h = ([\d.]+), tx = /), BOARDS: number[][] = new Function('F', `const ${LINE(/const (bz = [^;]+);/)}; return ${LINE(/const runs: [^=]+ = (\[\[.+\]\]);/)};`)(F);
/** what the look from e through p meets: a lit board behind it? */
const lit = (e: V, p: V) => { const dx = p.x - e.x, dy = p.y - e.y, dz = p.z - e.z; return BOARDS.some(([x0, z0, x1, z1]) => { const tx = x1 - x0, tz = z1 - z0, n = dx * tz - dz * tx; if (Math.abs(n) < 1e-9) return false; const k = ((x0 - e.x) * tz - (z0 - e.z) * tx) / n, m = ((x0 - e.x) * dz - (z0 - e.z) * dx) / n, y = e.y + dy * k; return k > 1 && m >= 0 && m <= 1 && y > 0.05 && y < TOP; }); };
const d1 = new V(), d2 = new V(), d3 = new V();
/** how near the straight way from e to p comes to the limb a-b */
const gap = (e: V, p: V, a: V, b: V) => { d1.subVectors(p, e); d2.subVectors(b, a); d3.subVectors(e, a); const A = d1.dot(d1), E = d2.dot(d2), B = d1.dot(d2), c = d1.dot(d3), f = d2.dot(d3), n = A * E - B * B; let s = E < 1e-9 ? clamp(-c / A, 0, 1) : n > 1e-9 ? clamp((B * f - c * E) / n, 0, 1) : 0, t = E < 1e-9 ? 0 : (B * s + f) / E; if (t < 0 || t > 1) { t = clamp(t, 0, 1); s = clamp((B * t - c) / A, 0, 1); } return d3.addScaledVector(d1, s).addScaledVector(d2, -t).length(); };
const LIMB: [string, string, number][] = [['hips', 'chest', 0.15], ['chest', 'neck', 0.12], ['armL', 'armR', 0.09], ['head', 'head', 0.115], ...['L', 'R'].flatMap((s) => ([['arm', 'fore', 0.05], ['fore', 'hand', 0.04], ['thigh', 'shin', 0.085], ['shin', 'foot', 0.055], ['foot', 'toe', 0.04]] as [string, string, number][]).map(([a, b, r]): [string, string, number] => [a + s, b + s, r]))];
type Limbs = [V, V, number][];
const limbs = (A: any, a: any): Limbs => { const I = a.view.rig.idx, J = (n: string): V => A.joint(a, I[n], new V(), 0, n === 'head' ? 0.1 : 0); return LIMB.map(([p, q, r]) => [J(p), J(q), r * BIG]); };
const wood = (s: number): Limbs => { const X = s * F.HX, p = (y: number, z: number) => new V(X, y, z); return [[p(0, -F.GW), p(F.GH, -F.GW), F.POST], [p(0, F.GW), p(F.GH, F.GW), F.POST], [p(F.GH, -F.GW), p(F.GH, F.GW), F.POST]]; };
/** the ball as the lens sees it: its middle and a ring */
const disc = (e: V, b: V) => { const w = new V().subVectors(b, e).normalize(), x = new V(w.z, 0, -w.x).normalize(), y = new V().crossVectors(w, x); return [b.clone(), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => b.clone().addScaledVector(x, Math.cos(i * 0.785) * 0.1).addScaledVector(y, Math.sin(i * 0.785) * 0.1))]; };

// ------------------------------------------------------------------ one goal, seen by all cameras at once
const VIEWS: [string, number, number][] = [['ÖNCE 16:9', 16 / 9, 1], ['16:9', 16 / 9, 1], ['21:9', 21 / 9, 2], ['4:3', 4 / 3, 0], ['9:16', 9 / 16, 1], ['ÖNCE 9:16', 9 / 16, 1]], NEW = (v: number) => v > 0 && v < 5, WORD = 0.65, END = 1.36, /** the picture of the scorer, as Show has it for every goal that is not a great one */ HERO = new Show(false, false).leaves;
/** seconds on the screen from the end of the flash until the big word, and after it */
interface Look { goal: string; view: number; time: [number, number]; lit: [number, number]; hid: [number, number]; out: number; edge: number; /** longest stretch without a clear ball before the word */ blind: number; px: number; keeper: number; frames: number; turn: number[]; jerk: number[]; push: number[]; back: number; behind: number; low: number; drop: number; place: string }
const LOOKS: Look[] = [], drift: number[] = [], zoomed: number[] = [], took: number[] = [], /** goals whose ball the simulation has let out through the side of the net */ torn: string[] = []; let touched = 0;
/** the camera this one has replaced */
class Old { P = new V(); L = new V(); t = 0; constructor(public cam: THREE.PerspectiveCamera, public goalX: number, public gz: number) {} update(dt: number, b: V) { const first = !this.t, s = Math.sign(this.goalX), u = smooth(0, 1.2, (this.t += dt)), k = first ? 1 : 1 - Math.exp(-dt * 7); this.P.set(this.goalX - s * lerp(7.5, 5.8, u), lerp(2.7, 1.6, u), this.gz + (this.gz > 0 ? -1 : 1) * lerp(6.5, 5.2, u)); this.L.lerp(new V(this.goalX + s * 0.7, 0.9 + b.y * 0.35, b.z * 0.8), k); const c = this.cam; c.position.copy(this.P); c.lookAt(this.L); c.fov = 44 * widen(c.aspect); c.updateProjectionMatrix(); c.updateMatrixWorld(); } }
const idle = newInput(), CAM = new THREE.PerspectiveCamera();
const stateOf = (S: Sim) => JSON.stringify([S.ball.x, S.ball.y, S.ball.z, S.ball.vx, S.ball.vy, S.ball.vz, S.rng.s, S.ps.map((p) => [p.x, p.z, p.state, p.t])]);
function film(S: Sim, A: any, e: Extract<Ev, { e: 'goal' }>, goal: string) {
  const luck = dice; dice = new Rng(9); // three.js rolls the same dice for every camera it makes: the match must not notice
  const s = Math.sign(S.ball.x), gx = s * F.HX, gz = S.ball.z, W = wood(s), hero = e.own ? S.mates(e.team).filter((p) => p.idx)[0] : e.by, party = new Party(S, hero, e.team, s, 'roar', ''), foe = S.gk(1 - e.team).id, told = tell(S, HERO), C: Clock = { acc: 0, ts: 1, due: DT, ...told }; party.pause = told.curve.waits;
  const director = (aspect: number, zoom: number) => { const cam = new THREE.PerspectiveCamera(40, aspect, 0.1, 300), D = new Director({ cam, post: { setDof() {} }, focusShadows() {} } as any, A); D.zoom = zoom; D.goalX = gx; D.gz = gz; D.beat = told.curve; D.cut('net'); return { cam, D }; };
  const eyes = VIEWS.map(([, aspect, zoom], view) => { const q = NEW(view) ? director(aspect, zoom) : null, cam = q?.cam ?? new THREE.PerspectiveCamera(40, aspect, 0.1, 300), look: Look = { goal, view, time: [0, 0], lit: [0, 0], hid: [0, 0], out: 0, edge: 0, blind: 0, px: 1e9, keeper: 0, frames: 0, turn: [], jerk: [], push: [], back: 0, behind: 0, low: 9, drop: 0, place: '' }; LOOKS.push(look); return { cam, D: q?.D, old: q ? null : new Old(cam, gx, gz), look, run: 0, pos: [] as V[], dir: new V(), was: new V(), w: -1, yaw: 0, way: 0 }; }), half = director(16 / 9, 1), far = director(16 / 9, 2);
  let inGoal = true;
  for (let n = 0; n * DT < END; n++) {
    const time = n * DT; let sdt = n ? pass(C, DT) : 0; C.acc += sdt; while (C.acc >= DT) { C.acc -= DT; const was = C.stop; A.prev(); party.step(DT); S.step(DT, idle); S.events.length = 0; sdt -= blow(C, was); } A.update(sdt, C.acc * 60, CAM, time, 900);
    // A hard return may already be on the pitch and wide of the posts
    // before this shot ends. Only a crossing through the cloth is a tear.
    if (s * S.ball.x <= F.HX) inGoal = false;
    if (inGoal && (Math.abs(S.ball.z) > F.GW + 0.2 || S.ball.y > F.GH + 0.2)) {
      torn.push(goal);
      inGoal = false;
    }
    const ball: V = A.ball, bodies = A.a.map((a: any) => ({ L: limbs(A, a), x: a.view.root.position.x, z: a.view.root.position.z, on: a.view.root.visible })), was = stateOf(S);
    for (const q of eyes) {
      const { cam, look } = q; if (q.old) q.old.update(DT, ball); else { const t0 = performance.now(); q.D!.update(DT, S, time, C.ts); if (!n) took.push(performance.now() - t0); }
      const eye = cam.position, part = time < WORD ? 0 : 1, p = ball.clone().project(cam), m = p.z > 1 ? 9 : Math.max(Math.abs(p.x), Math.abs(p.y)); if (!Number.isFinite(m)) throw Error('kamera sayı değil: ' + goal);
      if (time >= 0.1) {
        const D = disc(eye, ball), near = bodies.filter((b: any) => b.on && hypot(b.x - eye.x, b.z - eye.z) >= 1.6), share = (f: (p: V) => boolean) => D.filter(f).length / D.length, dark = share((p) => lit(eye, p)), shut = share((p) => [...near.map((b: any) => b.L), W].some((L: Limbs) => L.some(([a, b, r]) => gap(eye, p, a, b) < r)));
        look.time[part] += DT; if (dark > 0.34) look.lit[part] += DT; if (shut > 0.4) look.hid[part] += DT; if (m > 0.97) look.out++; look.edge = Math.max(look.edge, m); look.frames++; look.drop = Math.max(look.drop, bodies.filter((b: any) => b.on).length - near.length); const lost = dark > 0.34 || shut > 0.4 || m > 0.97; q.run = lost && !part ? q.run + DT : 0; look.blind = Math.max(look.blind, q.run); if (!part) look.px = Math.min(look.px, (F.BALL * 1080 * Math.max(cam.projectionMatrix.elements[5], cam.projectionMatrix.elements[0])) / ball.distanceTo(eye));
        const K: V = bodies[foe].L[0][0].clone().project(cam); if (K.z < 1 && Math.abs(K.x) < 0.97 && Math.abs(K.y) < 0.97) look.keeper++;
      }
      // how it moves: turn in degrees per second, its change from picture to picture, how hard the lens is pushed; a look away from the goal, and a turn back where it came from
      cam.getWorldDirection(q.dir); if (n) { const w = (Math.acos(clamp(q.dir.dot(q.was), -1, 1)) / DEG) / DT; look.turn.push(w); if (q.w >= 0) look.jerk.push(Math.abs(w - q.w)); q.w = w; const yaw = Math.atan2(q.dir.x, q.dir.z), d = (yaw - q.yaw) / DEG / DT; if (Math.abs(d) > 4) { if (q.way * d < 0) look.back++; q.way = d; } q.yaw = yaw; } else q.yaw = Math.atan2(q.dir.x, q.dir.z); q.was.copy(q.dir);
      q.pos.push(eye.clone()); const [a, b, c] = q.pos.slice(-3); if (c) look.push.push(hypot(a.x - 2 * b.x + c.x, a.y - 2 * b.y + c.y, a.z - 2 * b.z + c.z) / DT / DT); if (s * eye.x > F.HX - 1.2 || s * q.dir.x < 0.1) look.behind++; look.low = Math.min(look.low, eye.y); if (!n) look.place = `x ${r1(s * eye.x - F.HX)} y ${r1(eye.y)} z ${r1(eye.z)} açı ${Math.round(cam.fov)}`;
    }
    const one = eyes[1].D!; far.D.update(DT, S, time, C.ts); zoomed.push(far.cam.position.distanceTo(eyes[1].cam.position)); if (n % 2 === 0) { half.D.update(n ? DT * 2 : DT, S, time, C.ts); const X = (D: any): V => D.L; drift.push(half.cam.position.distanceTo(eyes[1].cam.position), X(half.D).distanceTo(X(one))); } if (stateOf(S) !== was) touched++;
  }
  dice = luck;
}

// ------------------------------------------------------------------ goals of real matches, played by the scripted player of bot.js
const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'), MATCHES = 14; let real = 0;
for (let g = 0; g < MATCHES; g++) {
  dice = new Rng(4100 + g); const foe = 1 + (g % 4), S = new Sim({ half: 80, difficulty: 0.76, seed: 910 + g * 7, human: true, style: STYLES[foe] }, [0.86, [0, 0.8, 0.76, 0.78, 0.76][foe]]), A = new Actors(S, TEAM, TEAM), I = newInput(), game = (G.__game = { S, ctl: {} as { bot?: (I: Input) => void } }); (0, eval)(BOT); S.setPhase('kickoff'); let on = false;
  for (let t = 0; t < 60 * 400 && S.phase !== 'full' && !S.so; t++) {
    const close = Math.abs(S.ball.x) > 24; if (close && !on) A.sync(true); on = close; A.prev(); game.ctl.bot!(I); S.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; if (on) A.update(DT, 1, CAM, t * DT, 900);
    const e = S.events.find((e) => e.e === 'goal'); S.events.length = 0; if (e?.e === 'goal') { real++; film(S, A, e, `maç ${g}, gol ${real}`); S.afterGoal((1 - e.team) as 0 | 1); on = false; } if (S.phase === 'half') { if (S.next === 'shootout') break; S.nextHalf(); on = false; }
  }
}
// ------------------------------------------------------------------ and into every part of both goals: height, side, pace, from where, and what the keeper does about it
type Shot = [y: number, z: number, v: number, dist: number, from: number, keeper: 'uçar' | 'geç kalır' | 'yerde' | 'önde'];
const shoot = ([y, z, v, dist, from, keeper]: Shot, n: number, down = false): boolean => {
  dice = new Rng(300 + n); const S = new Sim({ half: 600, difficulty: 0.76, seed: 700 + n, human: false, style: STYLES[1 + (n % 4)] }, [0.8, 0.8]), t = (n % 2) as 0 | 1, d = S.dir[t], g = S.gk(1 - t), by = S.ps[t * 11 + 9], b = S.ball, X = d * F.HX, R = new Rng(50 + n);
  for (const p of S.ps) { if (!p.idx || p === by) continue; p.x = X - d * (3 + R.next() * 14); p.z = (R.next() - 0.5) * 24; const u = clamp((p.x - (X - d * dist)) / (d * dist), 0, 1), w = p.z - lerp(from, z, u); if (Math.abs(w) < 1.6) p.z += Math.sign(w || 1) * 1.8; p.off = p.idx > 6; p.face = Math.atan2(X - p.x, -p.z); }
  S.setPhase('play'); S.set = null; S.tick = 4; S.now = S.sinceKick = 0.05; by.x = X - d * dist; by.z = from; by.face = Math.atan2(X - by.x, z - from); by.cool = 1; g.x = X - d * (keeper === 'önde' ? Math.min(5, dist * 0.5) : 1.2); g.z = keeper === 'önde' ? lerp(from, z, 0.5) + 1.2 : clamp(-z * 0.3, -1.5, 1.5); g.face = (-Math.PI / 2) * d; if (keeper === 'yerde' || down) Object.assign(g, { state: 'down', clip: 'stumble', t: 0, lock: 1.6 });
  Object.assign(b, { owner: null, x: by.x + d * 0.5, y: F.BALL, z: from, last: by, lastTeam: t }); (S as any).launch(X, y, z, (dist - 0.5) / v); b.shot = { by, t: 0, on: true, fine: false, dist, pen: false }; g.react = keeper === 'uçar' ? 0.12 : 0.5; const A = new Actors(S, TEAM, TEAM); A.sync(true);
  for (let i = 0; i < 200; i++) { A.prev(); S.step(DT, idle); A.update(DT, 1, CAM, i * DT, 900); const e = S.events.find((e) => e.e === 'goal'); S.events.length = 0; if (e?.e === 'goal') { film(S, A, e, `${y} m, ${z} yana, ${v} m/s, ${dist} m'den, kaleci ${keeper}`); return true; } if (S.phase !== 'play' || (b.owner && !b.owner.idx)) break; }
  return !down && shoot([y, z, v, dist, from, keeper], n, true);      // saved: once more, and this time he has slipped
};
const HOW: Shot[5][] = ['uçar', 'geç kalır', 'yerde', 'önde']; let made = 0, thrown = 0;
for (const y of [0.15, 0.5, 0.9, 1.3, 1.7, 2.1, 2.32]) for (const z of [-3.6, -2.2, -0.6, 0.6, 2.2, 3.6]) for (const v of [9, 19, 28]) { const n = thrown++; if (shoot([y, z, v, [6, 11, 18][n % 3], [-9, 0, 9][(n >> 1) % 3], HOW[n % 4]], n)) made++; }

// ------------------------------------------------------------------
const of = (v: number) => LOOKS.filter((l) => l.view === v), share = (L: Look[], k: 'lit' | 'hid', part: 0 | 1) => (100 * L.reduce((a, l) => a + l[k][part], 0)) / L.reduce((a, l) => a + l.time[part], 0), clear = (L: Look[]) => (100 * L.filter((l) => l.blind < 0.1).length) / L.length;
console.log(`\n1. GOLLER  ${MATCHES} maçta ${real} gol, atılan ${thrown} topun ${made}'i gol; ${WORD} sn'de büyük yazı gelir, ilk 0,1 sn parlama`); check('yeterince örnek', real >= 20 && made > thrown * 0.7); if (torn.length) console.log(`    bilgi: ${torn.length} golde top yan ağdan dışarı çıkıyor, kameranın değil Sim.fly'ın işi (${torn.slice(0, 4).join('; ')})`);
console.log('\n2. TOP GÖRÜNÜYOR MU\n' + ' '.repeat(62) + VIEWS.map(([n]) => n.padStart(11)).join(''));
const row = (name: string, f: (L: Look[]) => number, ok: (now: number, old: number) => boolean) => { const a = VIEWS.map((_, v) => f(of(v))), good = a.every((x, v) => !NEW(v) || ok(x, a[v === 4 ? 5 : 0])); if (!good) bad++; console.log(`  ${good ? '✓' : '✗'} ${name}`.padEnd(62) + a.map((x) => String(r1(x)).padStart(11)).join('')); };
row('yazıya kadar arkasında ışıklı reklam, yüzde', (L) => share(L, 'lit', 0), (x, o) => x < 4 && x < o * 0.2); row('yazıdan sonra arkasında ışıklı reklam, yüzde', (L) => share(L, 'lit', 1), (x, o) => x < o * 0.6);
row('yazıya kadar önünde biri ya da direk, yüzde', (L) => share(L, 'hid', 0), (x) => x < 2.5); row('yazıya kadar hep açık görünen gol, yüzde', clear, (x) => x > 92); row('en uzun kayıp, sn', (L) => Math.max(...L.map((l) => l.blind)), (x) => x < 0.45);
row('top resmin dışında, kare', (L) => L.reduce((a, l) => a + l.out, 0), (x) => x === 0); row('kenara en çok yaklaştığı yer, yüzde', (L) => 100 * Math.max(...L.map((l) => l.edge)), (x) => x < 92); row('kısa kenar 1080 iken çapı, ortanca', (L) => at(L.map((l) => l.px), 0.5), (x, o) => x > o * 1.1); row('kısa kenar 1080 iken çapı, en az', (L) => Math.min(...L.map((l) => l.px)), (x) => x > 24);
row('yenilen kaleci resimde, karelerin yüzdesi', (L) => (100 * L.reduce((a, l) => a + l.keeper, 0)) / L.reduce((a, l) => a + l.frames, 0), (x) => x > 70);
{ const R = of(1).filter((l) => l.goal.startsWith('maç')), O = of(0).filter((l) => l.goal.startsWith('maç')); check('gerçek maçların gollerinde de', share(R, 'lit', 0) < 4 && clear(R) > 92, `reklam önünde yüzde ${r1(share(O, 'lit', 0))} → ${r1(share(R, 'lit', 0))}, hep açık gol yüzde ${r1(clear(O))} → ${r1(clear(R))}`); }
{ const by = (name: string, f: (g: string) => string) => { const K: Record<string, [Look[], Look[]]> = {}; for (const v of [0, 1] as const) for (const l of of(v)) if (!l.goal.startsWith('maç')) (K[f(l.goal)] ??= [[], []])[v].push(l); console.log(`    ${name.padEnd(10)}` + Object.entries(K).map(([k, [o, n]]) => `${k}: ${Math.round(clear(o))} → ${Math.round(clear(n))}`).join('   ')); }; console.log('    hep açık görünen gol, yüzde, önce → şimdi (16:9)'); by('yükseklik', (g) => g.split(',')[0]); by('yer', (g) => g.split(', ')[1]); by('hız', (g) => g.split(', ')[2]); by('kaleci', (g) => g.split('kaleci ')[1]); }
console.log('    en kötüler: ' + of(1).filter((l) => l.blind > 0.09).sort((a, b) => b.blind - a.blind).slice(0, 8).map((l) => `${l.goal} (${l.blind.toFixed(2)} sn, reklam ${l.lit[0].toFixed(2)}, kapalı ${l.hid[0].toFixed(2)}, ${l.place})`).join('\n                '));

const some = (L: Look[]) => (L.length ? ' → ' + L.slice(0, 4).map((l) => `${VIEWS[l.view][0]} ${l.goal} (${l.place})`).join('; ') : ''); { const N = LOOKS.filter((l) => NEW(l.view)), L = N.filter((l) => l.out); if (L.length) console.log('    dışarı çıkanlar' + some(L)); console.log('    top en küçük' + some(N.sort((a, b) => a.px - b.px))); }
console.log('\n3. HAREKET'); { const N = LOOKS.filter((l) => NEW(l.view)), all = (k: 'turn' | 'jerk' | 'push', L = N) => L.flatMap((l) => l[k]), O = of(0);
  check('gözün izleyebileceği hızda döner', at(all('turn'), 1) < 75, `en çok ${Math.round(at(all('turn'), 1))} derece/sn, ortanca ${r1(at(all('turn'), 0.5))} (önce ${Math.round(at(all('turn', O), 1))}, ${r1(at(all('turn', O), 0.5))})`); check('sarsmadan başlar ve durur', at(all('jerk'), 0.999) < 12 && at(all('push'), 1) < 12, `kareler arası fark binde 999 ${r1(at(all('jerk'), 0.999))} derece/sn (önce ${r1(at(all('jerk', O), 0.999))}), ivme en çok ${r1(at(all('push'), 1))} m/sn²`);
  check('gidip gelmez', N.filter((l) => l.back > 1).length <= N.length * 0.02, `iki kez yön değiştiren ${N.filter((l) => l.back > 1).length} / ${N.length}`); check('sahada kalır, hep kaleye bakar, yere girmez', N.every((l) => !l.behind && l.low > 0.35), `en alçak ${r1(Math.min(...N.map((l) => l.low)))} m${some(N.filter((l) => l.behind))}`); check('merceğin dibinde silinen oyuncu yok', N.filter((l) => l.drop).length <= N.length * 0.02, `${N.filter((l) => l.drop).length} / ${N.length} (önce ${O.filter((l) => l.drop).length} / ${O.length})`); }
console.log('\n4. AYARLAR'); check('30 ve 60 kare/sn aynı yolu izler', at(drift, 1) < 0.35, `en çok ${(100 * at(drift, 1)).toFixed(0)} cm`); check('oyun kamerasının uzaklık ayarı bu resmi değiştirmez', at(zoomed, 1) === 0); check('yalnız bakar: top, oyuncular ve zar aynı kalır', touched === 0); check('yer seçimi bir kareye sığar', at(took, 0.5) < 6 && at(took, 0.99) < 16, `ortanca ${r1(at(took, 0.5))}, yüzde 99 ${r1(at(took, 0.99))} ms, ortalama ${r1(mean(took))}`);
console.log(`\n${bad ? bad + ' HATA' : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exitCode = bad ? 1 : 0;
