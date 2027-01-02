// node --experimental-transform-types tools/outroll.ts - a throw-in on the near line with another ball: does the first one roll on until it has left the picture, and is nothing left of it then? Real simulation, bones and match camera
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Follow, FOV, widen } from '../src/game/follow.ts';
import { Retrieve } from '../src/game/retrieve.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';
import { buildBall, grow, showBall } from '../src/render/ball.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot; let R = new Rng(7), bad = 0; Math.random = () => R.next();
const ok = (name: string, good: boolean, note: string) => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(48)} ${note}`); }, cm = (x: number) => (x * 100).toFixed(0) + ' cm';
const lens = (aspect = 16 / 9) => ({ cam: new THREE.PerspectiveCamera(FOV, aspect, 0.1, 300), eye: new Follow(), P: new V3(), L: new V3(), first: true });
type Lens = ReturnType<typeof lens>;
const shoot = (l: Lens, dt: number, s: Sim, ball: THREE.Vector3, zoom: number) => { l.eye.update(dt, s, ball, zoom, 0, l.cam.aspect, 1, l.first, l.P, l.L); l.first = false; l.cam.position.copy(l.P); l.cam.lookAt(l.L); l.cam.updateMatrixWorld(true); };
/** is any of the ball in the picture, and not behind the boards over there */
const q = new V3(), seen = (B: THREE.Vector3, { cam }: Lens) => { const r = F.BALL / (B.distanceTo(cam.position) * Math.tan(cam.fov / 2 / DEG)); q.copy(B).project(cam); return q.z < 1 && Math.abs(q.x) < 1 + r / cam.aspect && Math.abs(q.y) < 1 + r && !(B.z < -F.HZ - 5.2 && B.y + F.BALL < 1.05); };
/** The same for the ball as it is drawn, grown on a screen of 810 lines and against the planes that bound the picture: towards the corners a ball reaches further in than its size in the middle tells */
const cut = new THREE.Frustum(), M4 = new THREE.Matrix4(), orb = new THREE.Sphere(), whole = (B: THREE.Vector3, { cam }: Lens) => {
  const r = F.BALL * grow((F.BALL * 810 * cam.projectionMatrix.elements[5]) / B.distanceTo(cam.position)); orb.center.set(B.x, B.y + r - F.BALL, B.z); orb.radius = r; return cut.setFromProjectionMatrix(M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).intersectsSphere(orb) && !(B.z < -F.HZ - 5.2 && B.y + F.BALL < 1.05);
};

/** One throw-in, picture by picture. It knows nothing of how the game does it: a ball that was to be seen has to be in the next picture as well, where its way takes it, or that place is outside the picture */
interface Tale { side: number; /** it would have vanished without the second ball, and it did all the same */ need: boolean; gone: boolean; /** pictures with two balls, how long that was, s, and how often it began */ n: number; time: number; runs: number; /** the nearest it came to the line from outside, to the other ball and to the man who throws, m */ out: number; near: number; man: number; /** the most its pace changed from one picture to the next as a share of it, and the same where it bounced; how much faster it got, m/s; how far it turned, degrees */ jolt: number; bump: number; more: number; bend: number; /** there was one while the match ran; it was still to be seen in the last picture before it was taken away */ live: boolean; cut: boolean; at: number; /** the other ball in the first picture with both: how far beside the man, m, and whether it was to be seen there already */ beside: number; pops: boolean }
const tale = (side: number, at: number): Tale => ({ side, need: false, gone: false, n: 0, time: 0, runs: 0, out: 9, near: 99, man: 99, jolt: 0, bump: 0, more: 0, bend: 0, live: false, cut: false, at, beside: 0, pops: false });
/** the nearest two balls come between two pictures, each of them straight on from where the last one had it. `a`, `b` = from the one to the other in both */
const nearest = (a: THREE.Vector3, b: THREE.Vector3) => { const d = b.clone().sub(a), u = Math.max(0, Math.min(1, -a.dot(d) / (d.lengthSq() || 1))); return d.multiplyScalar(u).add(a).length(); };
class Watch {
  t: Tale; private gap: THREE.Vector3 | null = null; private last: THREE.Vector3 | null = null; private v = new V3(); private known = 0; private vis = false; private was = false; /** he gets another one; or he has got the first */ private spare = false; private done = false;
  private eye: typeof seen; constructor(side: number, at: number, eye = seen) { this.t = tale(side, at); this.eye = eye; }
  /** `ball` = the one of the match, `stray` = the other one, `hand` = he has it */
  see(dt: number, ball: THREE.Vector3, stray: THREE.Vector3 | null, hand: boolean, live: boolean, man: { x: number; z: number }, l: Lens) {
    const t = this.t; if (stray) { t.n++; t.time += dt; if (!this.was) { t.runs++; t.beside = ball.x - man.x; t.pops = this.eye(ball, l); } t.out = Math.min(t.out, Math.abs(stray.z) - F.HZ); const gap = stray.clone().sub(ball); t.near = Math.min(t.near, nearest(this.gap ?? gap, gap)); this.gap = gap; t.man = Math.min(t.man, hyp(stray.x - man.x, stray.z - man.z)); t.live ||= live; } else { this.gap = null; if (this.was && this.vis) t.cut = true; }
    const from = this.last; if (this.done) return; if (!this.spare && from) { // where is the first one now?
      if (hand && hyp(from.x - man.x, from.z - man.z) < 1.2) { this.done = true; return; }      // he has picked it up
      const e = from.clone().addScaledVector(this.v, dt), by = (b: THREE.Vector3) => hyp(b.x - from.x, b.z - from.z) < 0.1 + 1.5 * hyp(this.v.x, this.v.z) * dt; let now: THREE.Vector3 | null = ball;
      if (this.known > 1 && !by(ball)) { this.spare = true; const open = this.vis && this.eye(e, l); t.need = open; now = stray && by(stray) ? stray : null; if (open && !now) t.gone = true; } this.next(now, dt, l);
    } else if (this.spare) { if (this.was && !stray && this.vis && this.last && this.eye(this.last.clone().addScaledVector(this.v, dt), l)) t.gone = true; this.next(stray, dt, l); } else this.next(ball, dt, l);
    this.was = !!stray;
  }
  private next(b: THREE.Vector3 | null, dt: number, l: Lens) {
    if (!b) { this.last = null; this.vis = false; return; } if (this.last && dt > 0) { const v = b.clone().sub(this.last).divideScalar(dt), a = hyp(v.x, v.z), o = hyp(this.v.x, this.v.z), t = this.t; if (this.spare && this.known > 1 && o > 0.5) { t.more = Math.max(t.more, a - o); const lost = Math.abs(a - o) / o; if (v.y > this.v.y + 0.05) t.bump = Math.max(t.bump, lost); /* only the turf sends it up */ else t.jolt = Math.max(t.jolt, lost); t.bend = Math.max(t.bend, DEG * Math.acos(Math.min(1, (v.x * this.v.x + v.z * this.v.z) / (a * o || 1)))); } this.v.copy(v); this.known++; }
    this.last = b.clone(); this.vis = this.eye(b, l);
  }
}
const clean = (L: Tale[]) => { const two = L.filter((t) => t.n), max = (f: (t: Tale) => number) => Math.max(0, ...two.map(f)), min = (f: (t: Tale) => number) => Math.min(99, ...two.map(f));
  ok('eski top göz önünde kaybolmaz', !L.some((t) => t.gone || t.cut), `${L.filter((t) => t.need).length} sahnede gerekirdi, ${L.filter((t) => t.gone || t.cut).length} tanesinde yine kaybolur`);
  ok('yalnız gerekince ikinci top çizilir', two.every((t) => t.need && t.runs === 1) && max((t) => t.time) < 1, `${L.length} taçın ${two.length} tanesinde, en uzunu ${max((t) => t.time).toFixed(2)} s (${max((t) => t.n)} kare)`);
  ok('aynı yolda, aynı hızla yuvarlanır', max((t) => t.jolt) < 0.03 && max((t) => t.bump) < 0.15 && max((t) => t.more) < 0.05 && max((t) => t.bend) < 2, `iki kare arasında hızı en çok %${(max((t) => t.jolt) * 100).toFixed(1)} değişir, sekerken %${(max((t) => t.bump) * 100).toFixed(1)}, yönü ${max((t) => t.bend).toFixed(1)}°; hızlanmaz (${max((t) => t.more).toFixed(2)} m/s)`);
  ok('sahaya dönmez, oyun başlamadan gider', min((t) => t.out) > F.BALL && !two.some((t) => t.live), `çizgiye en çok ${cm(min((t) => t.out))} yaklaşır`);
  ok('yeni topa ve atana değmez', min((t) => t.near) > 1 && min((t) => t.man) > 1, `yeni topa en az ${min((t) => t.near).toFixed(1)} m, atana ${min((t) => t.man).toFixed(1)} m`); };

// ---------------------------------------------------------------- whole matches, only the ball and the lens
const print = (s: Sim) => { let h = 2166136261; for (const x of [...s.ps.flatMap((p) => [p.x, p.z, p.face, p.t]), s.ball.x, s.ball.y, s.ball.z, s.ball.vx, s.rng.s]) h = Math.imul(h ^ (Math.round(x * 1e6) | 0), 16777619) >>> 0; return h; };
function match(m: number, view = true) {
  const s = new Sim({ half: 600, difficulty: 0.76, seed: 300 + m, human: false }, [0.8, 0.8]), N = new Retrieve(), l = lens(), B = new V3(), I = newInput(), T: Tale[] = [], /** the same scenes, seen by the one who knows how the ball is drawn */ E: Tale[] = []; let w: Watch[] = []; s.wet = m % 2; s.setPhase('kickoff');
  for (let i = 0; i < 36000 && s.phase !== 'full' && !s.so; i++) {
    s.step(DT, I); s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); if (!view) continue;
    B.set(s.ball.x, s.ball.y, s.ball.z); const on = s.set?.kind === 'throwin' && (s.phase === 'dead' || s.phase === 'setpiece') ? s.set : null, p = N.p;
    if (on && N.set !== on) { N.plan(s, on); w = [seen, whole].map((eye) => new Watch(Math.sign(on.z), s.now, eye)); T.push(w[0].t); E.push(w[1].t); } else if (p && !on && p.state !== 'kick') { N.clear(); w = []; }
    const a = N.p; if (a) { N.step(DT, s, a.x, a.z, a.vx, a.vz, s.now, l.cam); if (on && (N.left > 0 || N.veiled)) N.ball(B, s.now); }
    shoot(l, DT, s, B, m % 3); if (a) for (const o of w) o.see(DT, B, N.stray.on ? N.stray.at : null, N.left <= 0 && !N.veiled, s.phase === 'play', { x: a.x + N.x, z: a.z + N.z }, l);
  }
  return { T, E, sim: print(s) };
}
/** The first ones are always the same and all of them count. A scene that needs the second ball is rare: more matches follow, one after the other and none left out, at least up to the last one in which
 *  something was wrong once (seed 335: the ball runs along the line, still in sight, and would come back over it much later), and then until there are enough scenes to look at */
const FIXED = 24, FOUND = 36, MOST = 240, ENOUGH = 5, games: ReturnType<typeof match>[] = [], needs = () => games.flatMap((g) => g.T).filter((t) => t.side > 0 && t.need).length; while (games.length < FOUND || (needs() < ENOUGH && games.length < MOST)) games.push(match(games.length));
const at = (t: Tale) => `${Math.floor(t.at / 60)}:${(t.at % 60).toFixed(2).padStart(5, '0')} (${t.at.toFixed(2)} s)`;
{ const all = games.flatMap((g) => g.T), near = all.filter((t) => t.side > 0), far = all.filter((t) => t.side < 0); const first = games.slice(0, FIXED).flatMap((g) => g.T).filter((t) => t.side > 0), edge = games.flatMap((g) => g.E).filter((t) => t.side > 0), gone = edge.filter((t) => t.gone || t.cut); console.log(`1. ${games.length} tam maç (${FIXED} sabit, ${games.length - FIXED} ek): ${all.length} taç, ${near.length} tanesi yakın çizgide`);
  ok('ölçülecek sahne vardır', needs() >= ENOUGH, `yakın çizgide ${needs()}, sabit ${FIXED} maçın ${first.length} tacında ${first.filter((t) => t.need).length}`); clean(near);
  ok('çizilen topun kenarı da göz önünde kaybolmaz', !gone.length, `${edge.filter((t) => t.need).length} sahnede gerekirdi, ${gone.length} tanesinde yine kaybolur${gone.map((t) => ` ${at(t)}`).join()}`); ok('uzak çizgide ikinci top yoktur', far.every((t) => !t.n), `orada ${far.filter((t) => t.gone).length} sahnede ilk top, yedek ele alınırken hâlâ kaybolur`);
  ok('maç resimden habersiz', match(2, false).sim === games[2].sim, 'aynı tohum resimsiz de aynı sonla biter');
  games.forEach(({ T }, m) => T.forEach((t, i) => { const lost = t.side > 0 && (t.gone || t.cut || games[m].E[i].gone || games[m].E[i].cut); if (t.n || lost) console.log(`       tohum ${300 + m}, kamera ${m % 3}, ${m % 2 ? 'ıslak' : 'kuru'} çim: çıkış ${at(t)}, sonra ${t.time.toFixed(2)} s iki top${lost ? ', ilk top göz önünde kaybolur' : ''}${t.n && !t.need ? ', gereksiz' : ''}`); })); }

// ---------------------------------------------------------------- the real Actors with real bones; only the shaders and the canvas are left out
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8'))]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player'].bones), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} };

/** The visible sphere is raised as well as enlarged. Test it against the
 * plane through the camera and the lip of the near stand, independently
 * of Retrieve's conservative margin. The far boards are already in whole. */
function overWall(ball: THREE.Vector3, lens: Lens) {
  if (!whole(ball, lens)) return false;
  const { y, z } = lens.cam.position, d = z - 40.1, h = y - 1.45;
  return d <= 0 || (orb.center.y - 1.45) * d + (40.1 - orb.center.z) * h + orb.radius * Math.hypot(h, d) >= 0;
}
interface Case { vz: number; vx: number; y: number; /** seconds after he has come to the line until somebody presses the button, below 0 = too early, null = the computer throws */ press: number | null; hz: number; zoom: number; aspect: number; wet: number; fullView?: boolean }
type Stage = { A: any; s: Sim; l: Lens; draw: (dt: number) => void };
/** `poke` is called in the third picture with two balls and ends it */
function play(c: Case, poke?: (g: Stage) => void) {
  R = new Rng(40); const human = c.press !== null, s = new Sim({ half: 600, difficulty: 0.76, seed: 4005, human, seats: human ? [1] : undefined }, [0.8, 0.8]), A: any = new Actors(s, TEAM, TEAM), I = newInput(), l = lens(c.aspect), X = 10;
  if (c.fullView) { l.cam.fov *= widen(c.aspect); l.cam.updateProjectionMatrix(); }
  s.wet = c.wet; s.setPhase('play'); s.set = null; for (const p of s.ps) { const [x, z] = s.anchor(p, X, 31, p.team === 1); p.x = x; p.z = z; p.vx = p.vz = 0; } Object.assign(s.ps[15], { x: X + Math.sign(c.vx) * -1.2, z: 30.5 }); /* he is at the line at once: the first ball has the least time */ s.putBall(X, 31.9); Object.assign(s.ball, { y: c.y, vx: c.vx, vz: c.vz, last: s.ps[5], lastTeam: 0 }); s.sinceKick = 0; A.sync(true);
  const k = A.blob.geometry.attributes.k.array as Float32Array, M = A.blob.instanceMatrix.array as Float32Array, end = k.length - 1, /** how fast it turns in the air or just down, and on the grass how far that is from rolling, rad/s */ turn: number[] = [], slip: number[] = []; let w: Watch | null = null, acc = 0, ready = -9, fine = true, back = 0, after = 0, down = 0;
  const draw = (dt: number) => { A.update(dt, Math.min(1, acc / DT), l.cam, 0, 900); A.contacts(); A.record(); shoot(l, dt, s, A.ball, c.zoom); };
  for (let i = 0; i < 8 * c.hz && after < 1; i++) {
    for (acc += 1 / c.hz; acc >= DT - 1e-9;) { acc -= DT; A.prev(); const b = I.pass, on = human && ready >= c.press! && ready < c.press! + 0.05; b.pressed = on && !b.down; b.released = !on && b.down; b.down = on; b.t = on ? b.t + DT : 0; s.step(DT, I); if (ready > -9) ready += DT; if (after) after += DT;
      for (const e of s.events) if (e.e === 'phase') { if (e.p === 'dead' && !w) { w = new Watch(1, s.now, c.fullView ? overWall : seen); ready = -s.eta(s.set!.taker, s.set!.x, s.set!.z + 0.32, 0.32); } if (e.p === 'setpiece') { A.ease(); ready = 0; } if (e.p === 'play' && w) after = DT; } s.events.length = 0; }
    const q0 = A.strayQ.clone(), o0 = A.stray?.clone(); draw(1 / c.hz); if (!w) continue; const o: THREE.Vector3 | null = A.stray; w.see(1 / c.hz, A.ball, o, A.thrower.has, s.phase === 'play', A.a[s.set?.taker.id ?? 0], l);
    if (o) { if (!(k[end] > 0.3 && hyp(M[end * 16 + 12] - o.x, M[end * 16 + 14] - o.z) < 1e-4 && M[end * 16] > 0.1)) fine = false; if (o0) { const v = q0.angleTo(A.strayQ) * c.hz; down = o.y < 0.13 ? down + 1 / c.hz : 0; if (down > 0.15) slip.push(Math.abs(v - Math.min(42, (hyp(o.x - o0.x, o.z - o0.z) * c.hz) / F.BALL))); else turn.push(v); } if (++back === 3 && poke) { poke({ A, s, l, draw }); break; } } else if (k[end] || M[end * 16]) fine = false;
  }
  return { t: w!.t, fine, turn, slip, c };
}
{ const L: ReturnType<typeof play>[] = [], HZ = [60, 30, 144, 75], PRESS = [null, 0, -0.25, 0.3], ASPECT = [16 / 9, 21 / 9, 4 / 3]; let n = 0;
  for (const [vz, vx, y] of [[7, 8, 0.125], [6.5, -8, 0.125], [6, 12, 0.5], [8, -10, 0.9], [7, 10, 0.3], [5, -13, 0.125], [9, 7, 0.125], [7.5, -9, 0.125], [6, 10, 0.125], [8, 12, 0.125], [10, -14, 0.4], [7, -7, 0.6]]) for (const zoom of [2, 1]) for (const press of PRESS) L.push(play({ vz, vx, y, press, hz: HZ[(n + (n >> 2)) % 4], zoom, aspect: ASPECT[n % 3], wet: +(n++ % 5 > 2) }));
  console.log(`\n2. ${L.length} kurulmuş yakın taç, gerçek oyuncular: ${HZ.join(', ')} Hz, üç ekran oranı, bilgisayar ile erken, hemen ve geç basan insan`); const T = L.map((q) => q.t), two = L.filter((q) => q.t.n), early = two.filter((q) => q.c.press !== null && q.c.press <= 0).length;
  ok('ölçülecek sahne vardır', two.length >= 12 && early >= 4 && HZ.every((h) => two.some((q) => q.c.hz === h)), `${two.length}, ${early} tanesinde hemen basılır`); clean(T); ok('temas gölgesi onunla gelir ve gider', L.every((q) => q.fine), 'her karede yerinde, top yokken sıfır');
  { const r = two.flatMap((q) => q.turn), g = two.flatMap((q) => q.slip); ok('dönmeyi sürdürür, çimde yuvarlanır', r.length > 20 && g.length > 20 && Math.min(...r) > 8 && Math.max(...r) < 43 && Math.max(...g) < 3, `${Math.min(...r).toFixed(0)} ile ${Math.max(...r).toFixed(0)} rad/s arası, çimde yuvarlanmadan en çok ${Math.max(...g).toFixed(1)} rad/s sapar`); }
  for (const { t, c } of two) if (c.press === null && c.aspect === ASPECT[0]) console.log(`       vx ${c.vx}, vz ${c.vz}, y ${c.y}, kamera ${c.zoom}, ${c.wet ? 'ıslak' : 'kuru'} çim, ${c.hz} Hz: ${t.time.toFixed(2)} s iki top`);

  console.log('\n3. Temizlik'); const c = two.find((q) => q.t.time > 0.12 && q.c.hz === 60)?.c ?? two[0].c, after = (f: (g: Stage) => void) => { let on = true, left = true; play(c, (g) => { on = !!g.A.stray; f(g); g.A.contacts(); const k = g.A.blob.geometry.attributes.k.array; left = !!g.A.stray || k[k.length - 1] > 0; }); return on && !left; };
  { let same = false; play(c, ({ A, draw }) => { const p = A.stray.clone(), r = A.strayQ.clone(); for (let i = 0; i < 90; i++) draw(0); same = !!A.stray && A.stray.distanceTo(p) < 1e-9 && r.angleTo(A.strayQ) < 1e-6; }); ok('duraklatınca yerinde durur', same, 'arka plandaki sekme de oyunu duraklatır'); }
  ok('yeni sahnede ve yeni maçta kalmaz', after(({ A }) => A.sync(true)) && after(({ A }) => A.sync()), 'Actors.sync');
  ok('tekrar ve donmuş kare onu göstermez', after(({ A, l }) => A.play(0, l.cam, 900)), 'Actors.play; kayıtta yalnız maçın topu var');
  ok('taç bitince kalmaz', after(({ s, draw }) => { s.set = null; s.setPhase('half'); draw(DT); }) && after(({ s, draw }) => { s.set = null; s.setPhase('play'); draw(DT); }), 'devre arası, oyun');
  ok('başka kameraya geçilince kalmaz', after(({ l, draw }) => { l.cam.position.set(0, 2, 0); l.cam.lookAt(-20, 1, -20); l.cam.updateMatrixWorld(true); draw(DT); }), 'yakın çekim'); }
// ---------------------------------------------------------------- the first ball rolls out just where the other one would come in
{ const L: ReturnType<typeof play>[] = [], HZ = [60, 30, 144, 75], PRESS = [null, 0, 0.3]; let n = 0;
  for (const vz of [11, 13, 16]) for (const vx of [0, 0.6, -0.6, 1.5, -1.5, 3, -3]) for (const y of [0.125, 0.5]) for (const zoom of [2, 1]) { L.push(play({ vz, vx, y, press: PRESS[n % 3], hz: HZ[(n + (n >> 2)) % 4], zoom, aspect: [16 / 9, 21 / 9, 4 / 3][(n >> 1) % 3], wet: +(n % 5 > 2) })); n++; }
  const two = L.filter((q) => q.t.n), side = (s: number) => two.filter((q) => q.t.beside * s > 0.5), aside = [...side(1), ...side(-1)]; console.log(`\n4. ${L.length} near throw-ins with the first ball rolling straight out, real players: ${HZ.join(', ')} Hz`); clean(L.map((q) => q.t));
  ok('tossed from beside it, to either side', side(1).length > 4 && side(-1).length > 4 && HZ.every((h) => aside.some((q) => q.c.hz === h)), `${two.length} with two balls, ${side(1).length} from the right, ${side(-1).length} from the left`);
  ok('nobody sees that one appear', !aside.some((q) => q.t.pops), `${aside.filter((q) => q.t.pops).length} of ${aside.length} begin inside the picture`);
  for (const [name, s] of [['right', 1], ['left', -1]] as const) { const c = side(s).find((q) => q.c.hz === 60 && q.t.n > 3)?.c; let still = false, left = true; if (c) play(c, ({ A, draw }) => { const a = A.ball.clone(), b = A.stray.clone(); for (let i = 0; i < 90; i++) draw(0); still = !!A.stray && A.ball.distanceTo(a) < 1e-9 && A.stray.distanceTo(b) < 1e-9; A.sync(true); left = !!A.stray; }); ok(`from the ${name}: both wait in a pause, none after a reset`, still && !left, c ? `vx ${c.vx}, vz ${c.vz}` : 'no such scene'); } }
{ const a = buildBall(), b = a.clone(); showBall(a, new V3(0, F.BALL, 0), 9); const f = a.userData.faint.value; showBall(b, new V3(3, F.BALL, 33), 40); ok('ekran kartına yük değildir', a.geometry === b.geometry && a.material === b.material && b.castShadow && a.userData.faint.value === f && f > 0, 'aynı geometri ve malzeme, asıl topun görünüşüne dokunmaz'); }

{
  const cases: Tale[] = [];
  for (const aspect of [9 / 16, 1, 4 / 3]) for (const zoom of [1, 2]) {
    for (const [vz, vx, y, hz] of [[13, 0.9, 0.5, 30], [16, 3, 1.6, 144], [9.5, -0.9, 1.6, 75], [10.5, -1.5, 1.6, 60], [21, 3, 1.6, 144], [25, -6.5, 1.6, 30]]) {
      cases.push(play({ aspect, zoom, vz, vx, y, hz, press: hz === 30 ? null : 0, wet: +(hz !== 30), fullView: true }).t);
    }
  }
  const two = cases.filter(t => t.n), lost = cases.filter(t => t.gone || t.cut || t.pops);
  ok('Tall match view hides both ends of each exchange', two.length >= 12 && !lost.length, two.length + ' exchanges, ' + lost.length + ' visible switches');
  ok('No return from the wall into play', two.every(t => t.near > 1 && t.out > F.BALL && !t.live && t.time < 1), 'longest carry ' + Math.max(...two.map(t => t.time)).toFixed(2) + ' s');
}

console.log(bad ? `\n${bad} HATA` : '\nhepsi sınırların içinde'); process.exitCode = bad ? 1 : 0;
