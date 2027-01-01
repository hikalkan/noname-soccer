// node --experimental-transform-types tools/cheer.ts - the celebration as the viewer gets it: goals of real matches, the clock, the running order and the lens of app.ts, the real skeletons. Does the scorer go through a movement or stand in a pose, do his friends come one by one and each with something of his own, is a late goal more than any other, and is everybody still in one piece
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import type { Clock } from '../src/game/actors.ts';
import { Rng } from '../src/core/math.ts';
import { Director } from '../src/game/director.ts';
import { F as PITCH } from '../src/game/field.ts';
import { Assist, COVER, feeling, GREAT, openers, Party, REACH, Show, trailed, weight, type Goal, type Tale } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Input, type Pl } from '../src/game/types.ts';
import { copy } from '../src/net/flow.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const DT = 1 / 60, DEG = 180 / Math.PI, G = globalThis as any, V3 = THREE.Vector3; type V = THREE.Vector3; let dice = new Rng(1), bad = 0; Math.random = () => dice.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(64)} ${note}`); }, at = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * u)] ?? 0, cm = (x: number) => (x * 100).toFixed(0) + ' cm', hyp = Math.hypot, cl = (x: number) => Math.max(0, Math.min(1, x));

// ------------------------------------------------------------------ the real Actors with real bones; only skin and canvas are left out, as in tools/contacts.ts
const json = (f: string) => JSON.parse(readFileSync(new URL('../public/assets/' + f, import.meta.url), 'utf8')).bones, BONES: any = { player: json('player.json'), keeper: json('keeper.json') };
G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors, blow, pass } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} };

// ------------------------------------------------------------------ one man in one picture
interface Man { id: number; clip: string; /** m/s */ v: number; /** false = left out of this picture, he would stand in front of the lens */ on: boolean; J: Record<string, V>; /** the same seen from his own hips, in the direction he faces: x = to his left */ own: Record<string, V>; /** where head and chest look, in the same way */ eyes: V; chest: V }
interface Shot { /** seconds since the lens is on the scorer */ t: number; men: Man[]; cam: THREE.PerspectiveCamera; /** the way the scorer faces */ yaw: number; /** 1 = a hand, a foot or his head touches the edge of the picture, on a wide or a narrow screen */ edge: number }
interface Film { clip: string; hero: number; shots: Shot[]; dice: boolean; /** from the event: an own goal */ own: boolean; /** an own goal that is no big one: Show has a shorter plan for it. A big one, as in the last minute, is told at full length */ brief: boolean; /** minute, score and who it was */ news: string; /** he has stopped for the man whose pass it was before he let go (highlight.ts) */ first: boolean }
const NAMES = ['hips', 'chest', 'neck', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'toeL', 'toeR'];
const LIMB: [string, string, number][] = [['hips', 'chest', 0.13], ['chest', 'neck', 0.1], ['armL', 'armR', 0.07], ['neck', 'top', 0.085], ...['L', 'R'].flatMap((s) => [['arm', 'fore', 0.045], ['fore', 'hand', 0.036], ['hand', 'tip', 0.03], ['thigh', 'shin', 0.07], ['shin', 'foot', 0.05]].map(([a, b, r]) => [a + s, b + s, r] as [string, string, number]))];
const UP = new V3(0, 1, 0), d1 = new V3(), d2 = new V3(), d3 = new V3();
/** how near two limbs come to each other */
const gap = (p: V, q: V, a: V, b: V) => { d1.subVectors(q, p); d2.subVectors(b, a); d3.subVectors(p, a); const A = d1.dot(d1) || 1e-9, E = d2.dot(d2) || 1e-9, B = d1.dot(d2), c = d1.dot(d3), f = d2.dot(d3), n = A * E - B * B; let s = n > 1e-9 ? cl((B * f - c * E) / n) : 0, t = (B * s + f) / E; if (t < 0 || t > 1) { t = cl(t); s = cl((B * t - c) / A); } return d3.addScaledVector(d1, s).addScaledVector(d2, -t).length(); };
function look(A: any, p: Pl): Man {
  const a = A.a[p.id], r = a.view.root, R = a.view.rig, I = R.idx, J: Record<string, V> = {}, own: Record<string, V> = {}, put = (n: string, b: string, x = 0, y = 0, z = 0) => { J[n] = A.joint(a, I[b], new V3(), x, y, z); }; for (const n of NAMES) put(n, n);
  put('top', 'head', 0, 0.17, 0.02); put('nose', 'head', 0, 0.08, 0.12); put('tipL', 'handL', 0.11, -0.11); put('tipR', 'handR', -0.11, -0.11); for (const n in J) own[n] = J[n].clone().sub(J.hips).applyAxisAngle(UP, -r.rotation.y);
  const way = (n: string) => new V3(0, 0, 1).applyQuaternion(R.wq[I[n]]); return { id: p.id, clip: a.clip.replace('_M', ''), v: hyp(p.vx, p.vz), on: r.visible, J, own, eyes: way('head'), chest: way('chest') };
}

// ------------------------------------------------------------------ matches of the scripted player of bot.js; every goal is told the way app.ts tells it
const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'), CAM = new THREE.PerspectiveCamera(), idle = newInput(), NEAR = 6;
/** The Actors know the party of every goal while it is told, as in app.ts, and have back what they had before when it is over. `tale` = this time he roars, and the party knows what the goal means to them */
function film(S: Sim, A: any, e: Goal, last: string, nth: number, tale?: Tale): Film {
  const s = Math.sign(S.ball.x), hero = e.own ? S.mates(e.team).filter((p) => p.idx).sort((a, b) => hyp(a.x - S.ball.x, a.z - S.ball.z) - hyp(b.x - S.ball.x, b.z - S.ball.z))[0] : e.by, big = weight(e, S, nth) >= GREAT;
  const drawn = S.rng.pick((e.own ? ['roar', 'fistpump', 'badge'] : big ? ['kneeslide', 'belly', 'backflip', 'roar', 'badge', 'ears'] : ['roar', 'fistpump', 'badge', 'kneeslide', hero.idx >= 9 ? 'backflip' : 'roar']).filter((c) => c !== last)), clip = tale ? 'roar' : drawn, run = S.rng.chance(0.6) ? 'wings' : '';
  const rng = S.rng.s, party = new Party(S, hero, e.team, s, clip, run, tale), show = new Show(big, e.own), C: Clock = { acc: 0, ts: 1, tsWant: 0.3, stop: 0.13, slow: 1.1, due: DT }, f: Film = { clip, hero: hero.id, shots: [], dice: S.rng.s === rng, own: e.own, brief: e.own && !big, news: `${Math.max(1, Math.ceil(S.minute))}' ${S.score.join('-')} #${e.by.id}`, first: false }, luck = dice, before = A.party; dice = new Rng(9); A.party = party;
  const eyes = [16 / 9, 4 / 3].map((aspect) => { const cam = new THREE.PerspectiveCamera(40, aspect, 0.1, 300); return { cam, D: new Director({ cam, post: { setDof() {} }, focusShadows() {} } as any, A) }; }); dice = luck; let t = -1, end = Infinity;
  for (let n = 0; n * DT < end; n++) {
    let sdt = pass(C, DT); C.acc += sdt; while (C.acc >= DT) { C.acc -= DT; const was = C.stop, r = S.rng.s; A.prev(); party.step(DT); f.dice &&= S.rng.s === r; S.step(DT, idle); S.events.length = 0; sdt -= blow(C, was); } A.update(sdt, C.acc * 60, CAM, n * DT, 900);
    const c = show.step(DT); if (c === 'hero') { t = 0; for (const { D } of eyes) { D.heroId = hero.id; D.heroSide = party.side; D.top = REACH[party.clip] ?? 0; D.cut('hero'); } } if (c === 'react') break; if (c === 'tape') end = n * DT + COVER; if (t < 0) continue;
    for (const { D } of eyes) D.update(DT, S, n * DT, C.ts); const cam = eyes[0].cam, all = S.ps.filter((p) => !p.off && (p === hero || (p.team === e.team && hyp(p.x - hero.x, p.z - hero.z) < NEAR))); A.clearLens(cam, 1.7, hero.id); A.sight(cam, hero.id); const men = all.map((p) => look(A, p)); men.sort((a, b) => +(b.id === hero.id) - +(a.id === hero.id));
    let edge = 0; for (const { cam } of eyes) for (const [n, dy] of [['head', 0.24], ['handL', 0], ['handR', 0], ['footL', -0.08], ['footR', -0.08], ['hips', 0]] as const) { const q = men[0].J[n].clone(); q.y = Math.max(0, q.y + dy); q.project(cam); edge = Math.max(edge, Math.abs(q.x), Math.abs(q.y)); }
    f.shots.push({ t, men, cam: cam.clone(), yaw: A.a[hero.id].view.root.rotation.y, edge }); t += DT;
  }
  f.first = (party as any).first; A.party = before; return f;
}
/** a goal as it was when the ball went in */
interface Moment { S: Sim; e: Goal; nth: number; tale: Tale }
/** The goals of all matches after which the game itself has a roar on its list (app.ts): as they were, and as the 2-2 in the last minute. By match and step, because both runs of a match begin with the same one */
const PLAIN = new Map<string, Moment>(), LATE = new Map<string, Moment>();
/** `last` = what the scorer before him has done: nobody does the same. `pal` = whose pass it was */
function keep(key: string, S: Sim, e: Goal, nth: number, goals: Goal[], last: string, pal: Pl | null) {
  for (const L of [PLAIN, LATE]) {
    const M = copy({ S, e, pal }); if (L === LATE) { M.S.lastMinute = true; M.S.score[0] = M.S.score[1] = 2; } const mood = feeling(M.e, M.S, trailed(goals, e.team));
    if (openers(mood, weight(M.e, M.S, nth) >= GREAT, e.by.idx >= 9).some((c) => c === 'roar' && c !== last)) L.set(key, { S: M.S, e: M.e, nth, tale: { pal: M.pal, mood, unlucky: e.own ? M.e.by : null } });
  }
}
/** It is told once more, and he roars. `alone` = nobody has set it up, as in the matches above: he has his moment to himself */
const again = (M: Moment, alone: boolean): Film => { const { S, e, nth, tale } = copy(M); dice = new Rng(S.tick); return film(S, new Actors(S, TEAM, TEAM), e, '', nth, alone ? { ...tale, pal: null } : tale); };
/** `drama` = every goal comes in the last minute and makes it 2-2, everything else is the same match */
function matches(n: number, drama: boolean): Film[] {
  const F: Film[] = []; for (let g = 0; g < n; g++) {
    dice = new Rng(4100 + g); const foe = 1 + (g % 4), S = new Sim({ half: 80, difficulty: 0.76, seed: 910 + g * 7, human: true, style: STYLES[foe] }, [0.86, [0, 0.8, 0.76, 0.78, 0.76][foe]]), A = new Actors(S, TEAM, TEAM), I = newInput(), game = (G.__game = { S, ctl: {} as { bot?: (I: Input) => void } }), nth: Record<number, number> = {}, goals: Goal[] = [], assist = new Assist(); (0, eval)(BOT); S.setPhase('kickoff'); let on = false, last = '';
    for (let t = 0; t < 60 * 400 && S.phase !== 'full' && !S.so; t++) {
      if (S.ball.shot && !on) A.sync(true); on = !!S.ball.shot; A.prev(); game.ctl.bot!(I); S.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; if (on) A.update(DT, 1, CAM, t * DT, 900);
      assist.step(S); const e = S.events.find((e) => e.e === 'goal'); S.events.length = 0; if (e?.e === 'goal') { const was: [boolean, number, number] = [S.lastMinute, S.score[0], S.score[1]]; if (!e.own) nth[e.by.id] = (nth[e.by.id] ?? 0) + 1; goals.push(e); keep(`${g} ${S.tick}`, S, e, nth[e.by.id] ?? 0, goals, last, assist.by); if (drama) { S.lastMinute = true; S.score[0] = S.score[1] = 2; } const f = film(S, A, e, last, nth[e.by.id] ?? 0); F.push(f); last = f.clip; [S.lastMinute, S.score[0], S.score[1]] = was; S.afterGoal((1 - e.team) as 0 | 1); on = false; }
      if (S.phase === 'half') { if (S.next === 'shootout') break; S.nextHalf(); on = false; }
    }
  } return F;
}
/** A defender rolls the ball over his own line, whatever the matches have brought: the goal itself is the simulation's. `late` = in the last minute, and it makes it 2-2 */
function ownGoal(late: boolean): Film | null {
  dice = new Rng(77); const S = new Sim({ half: 80, difficulty: 0.76, seed: 77, human: false, style: STYLES[1] }, [0.8, 0.8]), A = new Actors(S, TEAM, TEAM), d = S.dir[0], by = S.mates(1)[2];
  S.setPhase('play'); S.set = null; for (const p of S.ps) { p.x = d * (p.team ? 44 : p.idx ? 38 : -48); p.z = (p.idx - 5) * 4 + (p.team ? 0 : 2); } by.x = d * (PITCH.HX - 3); by.z = 1; by.cool = 2;
  S.putBall(d * (PITCH.HX - 1.2), 1); Object.assign(S.ball, { vx: d * 9, last: by, lastTeam: by.team }); S.sinceKick = 0.2; S.events.length = 0; A.sync(true);
  for (let t = 0; t < 60; t++) {
    A.prev(); S.step(DT, idle); A.update(DT, 1, CAM, t * DT, 900); const e = S.events.find((e) => e.e === 'goal'); S.events.length = 0;
    if (e?.e === 'goal') { if (late) { S.lastMinute = true; S.score[0] = S.score[1] = 2; } return film(S, A, e, '', 0); }
  } return null;
}

// ------------------------------------------------------------------ what is measured
/** seconds from the first picture of the scorer to the last, and the same with the news of the goal */
const lasts = (f: Film) => f.shots.at(-1)!.t, told = (f: Film) => `${f.news} ${lasts(f).toFixed(2)}`, short = (f: Film) => lasts(f) > 1.45 && lasts(f) < 1.55;
const DOWN = /^(kneeslide|belly)/, LEAP = /^(backflip|kneeslide|belly)/, angle = (a: V, b: V) => a.angleTo(b) * DEG, bent = (J: Record<string, V>, a: string, b: string, c: string) => angle(new V3().subVectors(J[b], J[a]), new V3().subVectors(J[c], J[b]));
const of = (f: Film, id: number) => f.shots.flatMap((s) => s.men.filter((m) => m.id === id)), hero = (f: Film) => of(f, f.hero), mates = (f: Film) => [...new Set(f.shots.flatMap((s) => s.men.slice(1).map((m) => m.id)))].map((id) => of(f, id).filter((m) => m.on)).filter((L) => L.length > 20);
/** the longest time in which both his hands and his head stay within 0.3 m, seen from his own hips */
const still = (L: Man[]) => { let m = 0; const P = ['handL', 'handR', 'head']; for (let i = 0; i < L.length; i++) { const lo = P.map((n) => L[i].own[n].clone()), hi = P.map((n) => L[i].own[n].clone()); let j = i; while (j < L.length && P.every((n, k) => { lo[k].min(L[j].own[n]); hi[k].max(L[j].own[n]); return lo[k].distanceTo(hi[k]) < 0.3; })) j++; m = Math.max(m, j - i); if (j === L.length) break; } return m * DT; };
const seen = (s: Shot, m: Man) => { const q = m.J.chest.clone().project(s.cam); return m.on && q.z < 1 && Math.abs(q.x) < 0.95 && Math.abs(q.y) < 1; };
/** two of his friends do the same at the same moment, with their hands up: longest time, seconds */
const twins = (f: Film) => { let m = 0; const run = new Map<string, number>(); for (const s of f.shots) { const L = s.men.slice(1).filter((q) => seen(s, q)), now = new Set<string>(); for (const a of L) for (const b of L) if (a.id < b.id && ['handL', 'handR'].every((n) => a.own[n].y > 0.35 && b.own[n].y > 0.35 && a.own[n].distanceTo(b.own[n]) < 0.2)) { const k = a.id + '-' + b.id; now.add(k); run.set(k, (run.get(k) ?? 0) + DT); m = Math.max(m, run.get(k)!); } for (const k of run.keys()) if (!now.has(k)) run.delete(k); } return m; };
/** metres a boot is dragged over the turf while it lies on it, all but those who slide on purpose */
const skated = (L: Man[]) => { let m = 0; for (let i = 1; i < L.length; i++) if (!DOWN.test(L[i].clip)) for (const s of ['L', 'R']) { const a = L[i - 1].J, b = L[i].J, y = (J: Record<string, V>) => Math.min(J['toe' + s].y - 0.03, J['foot' + s].y - 0.1); if (y(a) < 0.03 && y(b) < 0.03) { const n = 'toe' + s, d = hyp(b[n].x - a[n].x, b[n].z - a[n].z); if (d > 0.25 * DT) m += d; } } return m; };
/** the fastest joint of a gesture, m/s: nothing jumps from one place to another */
const speed = (L: Man[]) => { let m = 0; for (let i = 1; i < L.length; i++) if (L[i].clip && L[i - 1].clip && !LEAP.test(L[i].clip)) for (const n of NAMES) m = Math.max(m, L[i].own[n].distanceTo(L[i - 1].own[n]) / DT); return m; };
/** air between a hand and his own face and trunk */
const self = (m: Man) => Math.min(...['L', 'R'].flatMap((s) => ([['neck', 'top', 0.075], ['hips', 'chest', 0.1]] as const).map(([a, b, r]) => gap(m.J['hand' + s], m.J['tip' + s], m.J[a], m.J[b]) - r - 0.02)));
/** air between two men */
const clash = (a: Man, b: Man) => { if (a.J.hips.distanceTo(b.J.hips) > 2) return 9; let g = 9; for (const [p, q, r] of LIMB) for (const [x, y, z] of LIMB) g = Math.min(g, gap(a.J[p], a.J[q], b.J[x], b.J[y]) - r - z); return g; };
/** is the scorer's face behind somebody's arm or body? */
const masked = (s: Shot, own: boolean) => { const h = s.men[0], e = s.cam.position, p = h.J.nose; return s.men.some((m) => (m === h ? own : m.on && !own) && LIMB.some(([a, b, r]) => (m !== h || /^(fore|hand)/.test(a)) && gap(e, p, m.J[a], m.J[b]) < r)); };
/** he turns his chest to one side: is there a friend, or the lens with the stand behind it? 1 = yes, -1 = he turns to nobody, 0 = he looks ahead */
const turned = (s: Shot) => { const h = s.men[0], x = h.chest.x, side = Math.sign(x); if (!/^(roar|hug)/.test(h.clip) || Math.abs(x) < 0.17) return 0; const c = h.J.hips, near = s.men.slice(1).map((m) => m.J.hips).filter((p) => p.distanceTo(c) < 4); return [s.cam.position, ...near].some((p) => p.clone().sub(c).applyAxisAngle(UP, -s.yaw).x * side > 0) ? 1 : -1; };

const acts = (L: Man[]) => L.filter((m) => m.clip), pc = (x: number) => (100 * x).toFixed(1) + '%', part = <T,>(L: T[], g: (x: T) => boolean) => L.filter(g).length / L.length, share = <T,>(L: T[], g: (x: T) => boolean) => `${pc(part(L, g))} (${L.filter(g).length}/${L.length})`, q = (a: number[], d = 2) => `${at(a, 0.5).toFixed(d)} / ${at(a, 0.9).toFixed(d)} / ${at(a, 1).toFixed(d)}`;
/** seconds until he begins */
const starts = (f: Film) => f.shots.find((s) => s.men[0].clip === f.clip)?.t ?? 9, /** he turns to somebody */ turns = (f: Film) => f.shots.some((s) => turned(s) === 1), /** the second roar, with his fist above his head */ twice = (f: Film) => hero(f).some((m) => m.clip === 'roar' && Math.max(m.own.handL.y, m.own.handR.y) > m.own.top.y);
/** the scorers who roar. Nobody is no result: it is red */
function roaring(R: Film[], late: boolean) {
  const r = R.map((f) => still(acts(hero(f)))), T = R.flatMap((f) => f.shots.map(turned)), up = part(R, twice); ok('haykıran golcü bir duruşta kalmaz, s', R.length > 0 && at(r, 1) < 1, `${q(r)}  (${late ? '1.60 / 1.63 / 1.63' : '1.62 / 1.63 / 1.63'})`);
  ok('haykıran golcü birine döner: arkadaşına ya da tribüne', part(R, turns) > 0.8 && part(T, (t) => t < 0) < 0.01, `${share(R, turns)} gol, boşa ${share(T, (t) => t < 0)} kare`); ok(late ? 'son dakikada ikinci kez, yumruğu havada haykırır' : 'yumruğu havada ikinci haykırış son dakikaya kalır', late ? up > 0.9 : up < 0.35, share(R, twice) + ' gol');
}
function report(F: Film[], name: string, late: boolean) {
  const S = F.filter((f) => !DOWN.test(f.clip)), R = F.filter((f) => f.clip === 'roar'), shots = F.flatMap((f) => f.shots), M = F.flatMap(mates), all = [...F.map(hero), ...M], men = all.flat(), most = (g: (m: Man) => number) => Math.max(...men.map(g));
  console.log(`\n${name}: ${F.length} gol  (50 / 90 / 100 %, parantezde bu işten önceki ölçüm)`); if (R.length) roaring(R, late); else console.log('  --   bu maçlarda haykıran golcü yok: aynı gollerle aşağıda denetlenir');
  const h = S.map((f) => still(acts(hero(f)))), g = M.map((L) => still(acts(L))), w = part(F, (f) => twins(f) > 0.2); ok('hiçbir golcü donmaz, s', at(h, 1) < 1.4, `${q(h)}  (${late ? '1.13 / 1.53 / 1.63' : '0.90 / 1.63 / 1.63'})`); ok('arkadaşı da donmaz, s', at(g, 1) < 1, `${q(g)}  (${late ? '0.43 / 1.15 / 1.63' : '0.30 / 1.02 / 1.37'})`);
  ok('iki arkadaş ikiz gibi el kaldırmaz, gol', w < 0.15, `${pc(w)}  (${late ? '55.6%' : '42.5%'})`);
  const come = (k: number) => F.map((f) => f.shots.find((s) => s.men.slice(1).filter((m) => seen(s, m) && hyp(m.J.hips.x - s.men[0].J.hips.x, m.J.hips.z - s.men[0].J.hips.z) < 2.6).length >= k)?.t ?? 9), [c1, c2, c3] = [1, 2, 3].map((k) => at(come(k), 0.5)); ok('arkadaşları birer birer gelir, s', c1 < 0.9 && c2 - c1 > 0.2 && c3 - c2 > 0.2 && c3 < 2, `${[c1, c2, c3].map((x) => x.toFixed(2)).join(' / ')}  (${late ? '0.62 / 1.55 / 1.90' : '0.53 / 1.47 / 1.85'})`);
  const sk = S.map((f) => skated(hero(f))), sm = M.map(skated); ok('golcünün kramponu çimde sürüklenmez, m', at(sk, 0.5) < 1.6 && at(sk, 0.9) < 2.6, `${q(sk)}  (${late ? '2.96 / 3.58 / 4.30' : '2.95 / 3.67 / 5.42'})`); ok('arkadaşınınki de, m', at(sm, 0.5) < 1.6 && at(sm, 0.9) < 2.72, `${q(sm)}  (${late ? '1.45 / 2.47 / 10.14' : '1.49 / 2.72 / 3.95'})`);
  const v = all.map(speed), el = most((m) => Math.max(bent(m.J, 'armL', 'foreL', 'handL'), bent(m.J, 'armR', 'foreR', 'handR'))), kn = most((m) => Math.max(bent(m.J, 'thighL', 'shinL', 'footL'), bent(m.J, 'thighR', 'shinR', 'footR'))), nk = most((m) => angle(m.eyes, m.chest)); ok('hareketler arasında sıçrama yok, m/s', at(v, 1) < 21, q(v, 1)); ok('dirsek, diz, boyun kırılmaz, derece', el < 145 && kn < 175 && nk < 90, `${el.toFixed(0)} / ${kn.toFixed(0)} / ${nk.toFixed(0)}  (${late ? '138 / 132 / 80' : '141 / 167 / 80'})`); ok('eli kendi yüzüne ve gövdesine girmez', Math.min(...men.map(self)) > 0, cm(Math.min(...men.map(self))));
  const c = shots.filter((_, i) => i % 4 === 0).map((s) => { let m = 9; const V = s.men.filter((x) => x.on); for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) m = Math.min(m, clash(V[i], V[j])); return m; }); ok('iki kişi iç içe geçmez, en çok kolu sürtünür', part(c, (x) => x < -0.03) < 0.015 && Math.min(...c) > -0.1, `${pc(part(c, (x) => x < -0.03))} kare, en derin ${cm(Math.min(...c))}  (${late ? '0.6%, -13' : '0.7%, -12'} cm)`);
  ok('golcünün eli, başı, ayağı hep resimde', at(shots.map((s) => s.edge), 1) < 0.88, at(shots.map((s) => s.edge), 1).toFixed(3) + '  (0.853)'); ok('yüzünü ne arkadaşı ne kendi kolu kapatır', part(shots, (s) => masked(s, false)) < 0.01 && part(shots, (s) => masked(s, true)) < 0.01, `${pc(part(shots, (s) => masked(s, false)))}, ${pc(part(shots, (s) => masked(s, true)))}  (0.0%, ${late ? '1.0%' : '1.9%'})`);
  const go = S.map(starts), len = F.filter((f) => !f.brief).map(lasts), brief = F.filter((f) => f.brief); ok('sevinç geç kalmaz, süresi aynı, s', at(go, 1) < 1.4 && at(len, 0) > 2.9 && at(len, 1) < 3.2, `${q(go)}, sürer ${at(len, 0).toFixed(2)}-${at(len, 1).toFixed(2)}`);
  ok(late ? 'son dakikada kendi kalesine gol de uzun sürer, s' : 'kendi kalesine gol kısa sürer, s', late ? !brief.length : brief.every(short), F.filter((f) => f.own).map(told).join(', ') || 'bu maçlarda yok'); ok('simülasyonun zarına dokunmaz', F.every((f) => f.dice));
}
/** goals of each team, fewer say nothing */
const LEAST = 3;
/** Which celebration comes is up to the dice of the matches, and it may never be a roar. So the scorer roars here after every goal of theirs after which the game could have drawn one, whichever team has scored it */
function roars(L: Map<string, Moment>, name: string, late: boolean) {
  const M = [...L.values()], R = M.map((m) => again(m, true)), sides = [R.filter((f) => f.hero < 11), R.filter((f) => f.hero > 10)], both = (g: (f: Film) => boolean) => sides.map((F) => share(F, g)).join(' + '), tardy = R.filter((f) => starts(f) >= 1.4);
  console.log(`\n${name}: aynı maçlardan ${R.length} gol, ev sahibi + konuk`); ok(`iki takımdan da en az ${LEAST} gol`, sides.every((F) => F.length >= LEAST), sides.map((F) => F.length).join(' + ')); roaring(R, late);
  ok('iki takımda da birine döner', sides.every((F) => part(F, turns) > 0.8), both(turns)); ok(late ? 'iki takımda da ikinci kez haykırır' : 'iki takımda da ikinci haykırış yok', sides.every((F) => (late ? part(F, twice) > 0.9 : part(F, twice) < 0.35)), both(twice));
  if (late) { const P = M.filter((m) => m.tale.pal).map((m) => again(m, false)); ok('pası vereni varsa da: yalnız önce ona dönen bir kez haykırır', P.length >= LEAST && P.every((f) => twice(f) !== f.first), `iki kez ${share(P, twice)}, önce ona dönen ${share(P, (f) => f.first)}`); }
  console.log(`  --   lens geldikten 1.4 s sonra hâlâ başlamamış: ${share(R, (f) => tardy.includes(f))}${tardy.map((f) => `, ${f.news} ${starts(f).toFixed(2)}`).join('')}`);
}
report(matches(14, false), 'MAÇ', false); report(matches(14, true), 'SON DAKİKADA 2-2', true);
roars(PLAIN, 'HAYKIRIŞ, SIRADAN ANDA', false); roars(LATE, 'HAYKIRIŞ, SON DAKİKADA 2-2', true);
{ const f = ownGoal(false), g = ownGoal(true); console.log('\nKENDİ KALESİNE, kurulan sahne'); ok('sıradan anda kısa sürer, s', !!f?.brief && short(f), f ? told(f) : 'gol olmadı'); ok('son dakikada 2-2 yapan uzun sürer, s', !!g?.own && !g.brief && lasts(g) > 2.9 && lasts(g) < 3.2, g ? told(g) : 'gol olmadı'); }
console.log(bad ? `\n${bad} HATA` : '\nhepsi tamam'); process.exitCode = bad ? 1 : 0;
