// node --experimental-transform-types tools/slideprobe.ts [matches] [first seed] [duels 0|1] - where does the leg of a slide go wrong? tools/tackleboot.ts judges, this one only tells: the same matches and the same duels, and for each of its limits the worst slides, picture by picture
// "önce" = the leg as the clip draws it, "şimdi" = src/game/slideleg.ts. The same slide is drawn on a screen of 30 and one of 180 Hz as well
// Nothing is a mistake here, the exit code is always 0. One match again, without the duels: tools/slideprobe.ts 1 512 0
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, MATCHES = +(process.argv[2] ?? 96), FIRST = +(process.argv[3] ?? 500), DUELS = process.argv[4] !== '0'; let dice = new Rng(7); Math.random = () => dice.next();
/** as in tackleboot.ts: metres of the ball, a boot and what pointed toes add to a leg; steps he runs before a duel, steps in which no leg can be at a ball yet, m in front of him from where on a boot can be */
const BALL = 0.11, BOOT = 0.05, TOES = 0.16, RUN = 18, EARLY = 6, HIP = 0.25;
/** so many slides are named for each limit, and so many of them shown picture by picture, from so many pictures before the worst one until so many after it */
const NAMED = 5, SHOWN = 2, FROM = 4, TO = 3;

// the real Actors with real bones; only skin and canvas are left out, see slidefoot.ts
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

// ---------------------------------------------------------------- four pictures of one match
/** `every` = steps from one picture to the next, `sub` = pictures in a step */
const SCREENS = [{ now: false, every: 1, sub: 1 }, { now: true, every: 1, sub: 1 }, { now: true, every: 2, sub: 1 }, { now: true, every: 1, sub: 3 }];
interface Eye { A: any; dice: Rng; every: number; sub: number }
const eyes = (s: Sim, seed: number): Eye[] => SCREENS.map(({ now, every, sub }) => { const own = (dice = new Rng(seed)), A: any = new Actors(s, TEAM, TEAM); if (!now) { A.lead.clip = (_: Sim, p: Pl) => p.clip; A.lead.reach = () => {}; } A.sync(true); return { A, dice: own, every, sub }; });
/** step `i` is over. Returns who has drawn a picture of it */
const draw = (E: Eye[], i: number) => E.map((e) => { if (i % e.every !== e.every - 1) return false; dice = e.dice; for (let k = 1; k <= e.sub; k++) e.A.update((DT * e.every) / e.sub, k / e.sub, CAM, (i + k / e.sub) * DT, 900); return true; });

const JOINTS = ['thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'], line = new THREE.Line3(), spot = new V3();
/** one picture of him. side = the leg that leads, 1 left, -1 right; w = how far it is on its way from the clip to the ball; at, goal = where it goes just now and where it will go, degrees from straight ahead to its own side */
interface Shot { t: number; slide: boolean; clip: string; side: 1 | -1; air: number; short: number; ankle: THREE.Vector3; Q: THREE.Quaternion[]; knees: number[]; w: number; at: number; goal: number }
function shot(A: any, p: Pl): Shot {
  const a = A.a[p.id], G: Rig = a.view.rig, I = G.idx, side = a.clip.endsWith('_M') ? 1 : -1, n = side > 0 ? 'L' : 'R', at = (j: string, y = 0, z = 0): THREE.Vector3 => A.joint(a, I[j], new V3(), 0, y, z), sole = at('foot' + n, -0.02, 0.03), tip = at('toe' + n, 0.01, 0.065), heel = at('foot' + n, -0.045, -0.045), hip = at('thigh' + n), shin = at('shin' + n), ankle = at('foot' + n);
  const air = Math.min(...[[tip, sole], [heel, sole]].map(([x, y]) => line.set(x, y).closestPointToPoint(A.ball, true, spot).distanceTo(A.ball))) - BOOT - BALL, short = Math.max(0, hip.distanceTo(A.ball) - hip.distanceTo(shin) - shin.distanceTo(ankle) - TOES - BALL), Q = JOINTS.map((j) => G.list[I[j]].quaternion.clone());
  const L = A.lead.of[p.id], H = G.wp[I['thigh' + n]], round = (v?: THREE.Vector3 | null) => (v ? DEG * Math.atan2((v.x - H.x) * side, v.z - H.z) : NaN);
  return { t: p.t, slide: p.state === 'slide', clip: a.clip, side, air, short, ankle: ankle.sub(new V3(p.x, 0, p.z)), Q, knees: [1, 4].map((i) => 2 * DEG * Math.atan2(Q[i].x, Q[i].w)), w: L?.w ?? 0, at: round(L?.at), goal: round(L?.at && L.goal) };
}
/** one slide on every screen, null = no picture of that step; the picture before he has the ball or -1, how far that was from him and how far round, + = his left, radians; at somebody's foot, and not struck by him */
interface Film { F: (Shot | null)[][]; at: number; d: number; turn: number; carried: boolean; name: string }
const film = (name: string): Film => ({ F: SCREENS.map(() => []), at: -1, d: 0, turn: 0, carried: false, name }), take = (f: Film, E: Eye[], drawn: boolean[], p: Pl) => E.forEach((e, k) => f.F[k].push(drawn[k] ? shot(e.A, p) : null));
/** where the ball is, as `slideContact` finds it at the beginning of the step */
const found = (s: Sim, p: Pl) => { const b = s.ball, x = b.x - p.x, z = b.z - p.z, o = b.owner; return { d: hyp(x, z), turn: Math.atan2(x * Math.cos(p.face) - z * Math.sin(p.face), x * Math.sin(p.face) + z * Math.cos(p.face)), carried: !!o && o.state !== 'kick' }; };

// ---------------------------------------------------------------- the same slides as in tackleboot.ts
const FILMS: Film[] = [];
{
  const run = (seed: number, each: (s: Sim, i: number, go: () => void) => void) => { const s = new Sim({ half: 100, difficulty: [0.45, 0.62, 0.76, 0.95][seed % 4], seed, human: false, style: STYLES[seed % 5] }, [0.8, 0.8]), I = newInput(); s.setPhase('kickoff'); for (let i = 0; i < 60 * 260 && s.phase !== 'full' && !s.so; i++) { each(s, i, () => s.step(DT, I)); s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); } };
  for (let seed = FIRST; seed < FIRST + MATCHES; seed++) {
    const downs: number[] = []; run(seed, (s, i, go) => { go(); if (s.events.some((e) => e.e === 'slide')) downs.push(i); }); let E: Eye[] = [], on: { p: Pl; f: Film }[] = [];
    run(seed, (s, i, go) => {
      if (!downs.some((d) => i > d - 60 && i < d + 90)) { E = []; on = []; go(); return; } if (!E.length) E = eyes(s, seed); const had = on.map(({ p }) => ({ ...found(s, p), was: p.slideHit })); for (const e of E) e.A.prev(); go(); const drawn = draw(E, i);
      on.forEach(({ p, f }, j) => { const { was, ...q } = had[j]; if (p.slideHit && !was && f.at < 0) Object.assign(f, q, { at: f.F[1].length - 1 }); });
      for (const e of s.events) if (e.e === 'slide' && !s.rescue.lunge(e.p)) { const f = film(`maç ${seed}, adım ${i}, oyuncu ${e.p.id}`); on.push({ p: e.p, f }); FILMS.push(f); } for (const { p, f } of on) if (f.F[1].length < 95) take(f, E, drawn, p);
    });
  }
}
const matches = FILMS.length, button = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on && q.down ? q.t + DT : 0; q.down = on; };
interface Duel { team: 0 | 1; way: 1 | -1; v: number; from: number; far: number; off: number; seed: number }
function duel(c: Duel): Film | null {
  const { team, way: k, v } = c, s = new Sim({ half: 600, difficulty: 0.76, seed: c.seed, human: true, seats: [0, 1], style: STYLES[1] }, [0.8, 0.8]), o = s.ps[team * 11 + 9], p = s.ps[(1 - team) * 11 + 3 + (c.seed % 6)], b = s.ball, I = [newInput(), newInput()], his = I[team], my = I[1 - team];
  s.dir = (team ? -k : k) > 0 ? [1, -1] : [-1, 1]; s.setPhase('play'); s.set = null; s.now = 20; for (const q of s.ps) { s.resetPl(q); q.off = q !== o && q !== p; } s.people.all[team].man = o; s.people.all[1 - team].man = p;
  Object.assign(o, { x: -20 * k, z: 0, vx: v * k, face: (Math.PI / 2) * k, ph: (c.seed % 7) / 7 }); Object.assign(p, { x: -40 * k, z: 25 * k }); s.putBall(o.x + 0.6 * k, 0); s.gain(o); s.sinceKick = 2; his.mx = k * Math.min(1, v / 5.8); his.sprint = v > 6; for (let t = 0; t < 30; t++) s.step(DT, I); if (b.owner !== o) return null;
  const x = o.x + (v * 0.2 + Math.cos(c.from) * c.far) * k, z = o.z + Math.sin(c.from) * c.far * k, g = Math.atan2(b.x - x, b.z - z) + c.off * k, ux = Math.sin(g), uz = Math.cos(g), T = RUN * DT; s.resetPl(p); Object.assign(p, { x: x + (v * k - ux * 6) * T, z: z - uz * 6 * T, vx: ux * 6, vz: uz * 6, face: g, ph: ((c.seed * 3) % 11) / 11 }); my.mx = ux; my.mz = uz; s.events.length = 0;
  const E = eyes(s, c.seed), r = film(`ikili ${JSON.stringify(c)}`); let went = false;
  for (let t = 0; t < 100 + RUN && s.phase === 'play'; t++) { button(my, 'slide', t >= RUN && t < RUN + 3); const had = found(s, p), was = p.slideHit; for (const e of E) e.A.prev(); s.step(DT, I); const drawn = draw(E, t); s.events.length = 0; if (p.state === 'slide') went = true; if (!went) continue; if (p.slideHit && !was && r.at < 0 && r.F[1].length) Object.assign(r, had, { at: r.F[1].length - 1 }); take(r, E, drawn, p); }
  return went ? r : null;
}
if (DUELS) { let i = 0; for (const v of [2.5, 5, 8]) for (let a = 0; a < 12; a++) for (const far of [1.6, 2.2, 2.8, 3.4]) for (const off of [0, 1.05, -1.05, 1.35, -1.35]) { const f = duel({ seed: 31000 + i, v, from: (a / 12) * Math.PI * 2 + 0.1, far, off, team: (i & 1) as 0 | 1, way: i & 2 ? 1 : -1 }); if (f) FILMS.push(f); i++; } }

// ---------------------------------------------------------------- what is measured
/** something in picture `i`, the higher the worse */
interface Hit { v: number; i: number; what: string }
const NONE: Hit = { v: -Infinity, i: -1, what: '' }, worst = (a: Hit[]) => a.reduce((x, y) => (y.v > x.v ? y : x), NONE), angle = (a: THREE.Quaternion, b: THREE.Quaternion) => 2 * DEG * Math.acos(Math.min(1, Math.abs(a.dot(b))));
/** every picture of a screen that has one for each step */
const full = (f: Film, k: 0 | 1) => f.F[k] as Shot[];
const joint = (S: Shot[], i: number): Hit[] => (i > 2 && S[i].slide && S[i - 1].slide ? S[i].Q.map((q, j) => ({ v: angle(q, S[i - 1].Q[j]) - angle(S[i - 1].Q[j], S[i - 2].Q[j]), i, what: JOINTS[j] })) : []);
const foot = (S: Shot[], i: number): Hit[] => (i > 2 && S[i].slide && S[i - 2].slide && S[i].t > 0.05 ? [{ v: S[i].ankle.clone().add(S[i - 2].ankle).addScaledVector(S[i - 1].ankle, -2).length(), i, what: 'öndeki ayak' }] : []);
const knee = (S: Shot[], i: number): Hit[] => (S[i].slide ? S[i].knees.map((x, j) => ({ v: -x, i, what: `${j ? 'sağ' : 'sol'} diz, ${(j ? -1 : 1) === S[i].side ? 'öndeki' : 'arkadaki'} bacak` })) : []);
/** what is left between boot and ball that his leg is not too short for, of the balls tackleboot.ts asks for: at somebody's foot, not too early, in front of his hip and on the side of today's leg */
const left = (f: Film, S: Shot[]): Hit[] => { if (f.at < EARLY || !f.carried || Math.cos(f.turn) * f.d < HIP || (Math.abs(Math.sin(f.turn) * f.d) > 0.12 && Math.sign(f.turn) !== full(f, 1)[f.at].side)) return []; const q = S[f.at]; return [{ v: q.air - q.short, i: f.at, what: `top ${f.d.toFixed(2)} m uzakta, ${Math.abs(f.turn * DEG).toFixed(0)}° ${f.turn > 0 ? 'solda' : 'sağda'}, bacağın aldığı yol %${(100 * q.w).toFixed(0)}` }]; };
/** m from the ankle of the screen of 60 Hz to that of screen `k` in the same step */
const screen = (k: number) => (f: Film): Hit[] => full(f, 1).flatMap((q, i) => { const o = f.F[k][i]; return o && q.slide && q.t > 0.05 ? [{ v: q.ankle.distanceTo(o.ankle), i, what: q.clip === o.clip ? '' : `başka bacak: ${q.clip} / ${o.clip}` }] : []; });
const all = (f: Film, k: 0 | 1, m: (S: Shot[], i: number) => Hit[]) => full(f, k).flatMap((_, i) => m(full(f, k), i));

const deg = (x: number) => `${x.toFixed(1)}°`, cm = (x: number) => `${(100 * x).toFixed(1)} cm`, num = (x: number, d = 0, n = 5) => (Number.isFinite(x) ? x.toFixed(d) : '-').padStart(n), pick = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? NaN;
/** around picture `i`: what he does, what his leg was told, and what comes of it */
function show(f: Film, i: number) {
  const S = full(f, 1); console.log('        kare     t     w   yön → hedef   diz sol / sağ   eklem hızlanması       ayak      hava'); for (let j = Math.max(0, i - FROM); j <= Math.min(S.length - 1, i + TO); j++) {
    const q = S[j], a = worst(joint(S, j)), b = worst(foot(S, j)); console.log(`      ${j === i ? '>' : ' '} ${num(j, 0, 4)} ${num(q.t, 3)} ${num(q.w, 2)}  ${num(q.at, 0, 4)} → ${num(q.goal, 0, 4)}°  ${num(q.knees[0], 1, 6)} / ${num(q.knees[1], 1, 6)}  ${num(a.v, 0, 5)}° ${a.what.padEnd(8)}  ${num(b.v, 3, 7)} m ${num(q.air, 2, 6)} m${j === f.at ? '  temastan önceki kare' : ''}${q.slide ? '' : '  kalktı'}`);
  }
}
function tell(title: string, text: (v: number) => string, now: (f: Film) => Hit[], was?: (f: Film) => Hit[]) {
  const of = (m: (f: Film) => Hit[]) => FILMS.map((f) => ({ f, h: worst(m(f)) })).filter(({ h }) => h.i >= 0), sum = (a: { h: Hit }[]) => { const v = a.map(({ h }) => h.v); return v.length ? `ortanca ${text(pick(v, 0.5))}, %99 ${text(pick(v, 0.99))}, en çok ${text(pick(v, 1))}` : '-'; }, L = of(now).sort((a, b) => b.h.v - a.h.v);
  console.log(`\n${title}  (${L.length} kayış)\n    şimdi ${sum(L)}`); if (was) console.log(`    önce  ${sum(of(was))}`); L.slice(0, NAMED).forEach(({ f, h }, n) => { console.log(`    ${n + 1}. ${text(h.v)}  ${h.what}${h.what ? ', ' : ''}kare ${h.i} | ${f.name}`); if (n < SHOWN) show(f, h.i); });
}

console.log(`${FILMS.length} kayış: ${matches} maçlarda (tohum ${FIRST}-${FIRST + MATCHES - 1}), ${FILMS.length - matches} ikili mücadelede`);
tell('1. Eklem tek karede ne kadar hızlanıyor', deg, (f) => all(f, 1, joint), (f) => all(f, 0, joint));
tell('2. Öndeki ayağın yolu tek karede ne kadar değişiyor', cm, (f) => all(f, 1, foot), (f) => all(f, 0, foot));
tell('3. Diz ne kadar ters  (eksi = düz bacaktan bükülü, artı = ters)', deg, (f) => all(f, 1, knee), (f) => all(f, 0, knee));
tell('4. Bacağın boyu yettiği topla krampon arasında kalan hava', cm, (f) => left(f, full(f, 1)), (f) => left(f, full(f, 0)));
tell('5. 30 Hz ekranda ayak 60 Hz\'dekinden ne kadar uzakta', cm, screen(2)); tell('6. 180 Hz ekranda ayak 60 Hz\'dekinden ne kadar uzakta', cm, screen(3));
