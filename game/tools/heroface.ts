// node --experimental-transform-types tools/heroface.ts [maç] - gol sevincinde golcünün yüzü: kaç karede arkadan görünür, önünü kim ya da ne kapatır, kamera çevresinde ne kadar hızlı döner. partycam.ts'nin maçları ve onun görmediği yenileri, iki kale ayrı ayrı
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import type { Clock } from '../src/game/actors.ts';
import { clamp, DEG, hypot, Rng, wrapPi } from '../src/core/math.ts';
import { Director } from '../src/game/director.ts';
import { F } from '../src/game/field.ts';
import { COVER, feeling, GREAT, openers, Party, REACH, Show, weight, type Goal } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Input, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

/** the first KNOWN matches are those of partycam.ts, nobody has tuned anything on the others */
const DT = 1 / 60, KNOWN = 14, MATCHES = +(process.argv[2] ?? 42), G = globalThis as any, V3 = THREE.Vector3, CAM = new THREE.PerspectiveCamera(), IDLE = newInput(); type V = THREE.Vector3;
let dice = new Rng(1); Math.random = () => dice.next();
const pc = (n: number, of: number) => `%${((100 * n) / (of || 1)).toFixed(2)}`, deg = (a: number) => Math.round(a / DEG);

// ------------------------------------------------------------------ the real Actors with real bones, without skin and canvas, as in partycam.ts
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors, blow, pass } = await import('../src/game/actors.ts'), BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} };

// ------------------------------------------------------------------ what a goal may be, the cases of partycam.ts
interface Case { name: string; score: [number, number]; down: number; late?: boolean; dist?: number; pal?: boolean; own?: boolean }
const CASES: Case[] = [
  { name: 'son dakika 2-1', score: [2, 1], down: 0, late: true }, { name: 'uzak şut', score: [1, 0], down: 0, dist: 25 }, { name: 'asist', score: [1, 0], down: 0, pal: true }, { name: 'farkı kapama 1-2', score: [1, 2], down: 2 },
  { name: 'beraberlik', score: [1, 1], down: 1 }, { name: 'tek başına', score: [2, 1], down: 0 }, { name: 'son dakika, asist', score: [2, 1], down: 1, late: true, pal: true }, { name: 'son dakika 1-2', score: [1, 2], down: 2, late: true, pal: true },
  { name: 'asist, 3-0', score: [3, 0], down: 0, pal: true }, { name: 'teselli 1-4', score: [1, 4], down: 4 }, { name: 'uzak şut, asist', score: [2, 1], down: 0, dist: 22, pal: true }, { name: 'kendi kalesine', score: [1, 0], down: 0, own: true },
];

// ------------------------------------------------------------------ what can hide a face
/** from joint to joint, how thick */
const LIMB: [string, string, number][] = [['hips', 'chest', 0.15], ['chest', 'neck', 0.12], ['armL', 'armR', 0.09], ['head', 'head', 0.115], ...['L', 'R'].flatMap((s) => ([['arm', 'fore', 0.05], ['fore', 'hand', 0.04], ['thigh', 'shin', 0.085], ['shin', 'foot', 0.055]] as const).map(([a, b, r]): [string, string, number] => [a + s, b + s, r]))];
/** his own arms: whoever cheers may cover his face with them, that is his affair and only counted */
const ARMS = LIMB.filter(([a]) => /^fore/.test(a));
/** metres between the lines e-p and a-b */
const seg = (e: V, p: V, a: V, b: V) => { const d1 = p.clone().sub(e), d2 = b.clone().sub(a), d3 = e.clone().sub(a), A = d1.dot(d1), E = d2.dot(d2), B = d1.dot(d2), c = d1.dot(d3), f = d2.dot(d3), n = A * E - B * B; let s = E < 1e-9 ? clamp(-c / A, 0, 1) : n > 1e-9 ? clamp((B * f - c * E) / n, 0, 1) : 0, t = E < 1e-9 ? 0 : (B * s + f) / E; if (t < 0 || t > 1) { t = clamp(t, 0, 1); s = clamp((B * t - c) / A, 0, 1); } return d3.addScaledVector(d1, s).addScaledVector(d2, -t).length(); };
/** posts, bar and netting of both goals between the lens and the face: 'direk', 'ağ' or nothing */
function goalFrame(e: V, p: V) {
  for (const s of [1, -1]) {
    const X = s * F.HX, at = (y: number, z: number, x = X) => new V3(x, y, z); if ([[at(0, -F.GW), at(F.GH, -F.GW)], [at(0, F.GW), at(F.GH, F.GW)], [at(F.GH, -F.GW), at(F.GH, F.GW)]].some(([a, b]) => seg(e, p, a, b) < F.POST)) return 'direk';
    const inside = (q: V) => s * q.x > F.HX && s * q.x < F.HX + F.GD && Math.abs(q.z) < F.GW && q.y < F.GH, out = (q: V) => s * q.x <= F.HX; for (let i = 1, was = inside(e); i <= 200; i++) { const q = e.clone().lerp(p, i / 200), now = inside(q), from = e.clone().lerp(p, (i - 1) / 200); if (now !== was && !out(now ? from : q)) return 'ağ'; was = now; }
  }
  return '';
}

// ------------------------------------------------------------------ the pictures
/** one picture: seconds since the lens is on him, in which direction from him it stands, how far that is from where his trunk and his face look, radians (face 0 = his head is thrown back or upside down, that is no matter of the side), how fast the lens goes round him, rad/s,
 *  who or what is in front of his face, his own arm in front of it, the man he thanks is left out of the picture, and where all of this is */
interface Frame { t: number; way: number; body: number; face: number; round: number; by: string; own: boolean; gone: boolean; note: string }
interface Shot { match: number; goal: number; end: number; name: string; aspect: number; f: Frame[] }
const WINDOWS = [16 / 9, 9 / 16], SHOTS: Shot[] = [], BACK = 80 * DEG;
const inside = (q: V) => q.z < 1 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1;
const near = (q:{ x: number; z: number }, L: Pl[]) => L.filter((p) => p.idx && !p.off).sort((a, b) => hypot(a.x - q.x, a.z - q.z) - hypot(b.x - q.x, b.z - q.z));

/** one goal, the nth, told as app.ts tells it */
function film(S: Sim, A: any, eyes: { cam: THREE.PerspectiveCamera; D: Director }[], e: Goal, kase: Case, n: number, last: string): { clip: string; f: Frame[][] } {
  const by = kase.own ? near(S.ball, S.mates((1 - e.team) as 0 | 1))[0] : e.by.team === e.team ? e.by : S.mates(e.team)[9], g: Goal = { ...e, own: !!kase.own, by, dist: kase.dist ?? 11 }, hero = g.own ? near(S.ball, S.mates(e.team))[0] : by, big = weight(g, S, 1) >= GREAT, mood = feeling(g, S, kase.down);
  const clip = S.rng.pick(openers(mood, big, hero.idx >= 9).filter((c) => c !== last)), pal = kase.pal ? near(hero, S.mates(e.team)).filter((p) => p !== hero)[n % 4] : null; S.shotFrom = g.dist; S.lastShot = { by, t: S.now };
  const party = new Party(S, hero, e.team, Math.sign(S.ball.x), clip, S.rng.chance(0.6) ? 'wings' : '', { pal, mood, unlucky: g.own ? by : null }), show = new Show(big, g.own), C: Clock = { acc: 0, ts: 1, tsWant: 0.3, stop: 0.13, slow: 1.1, due: DT }, a = A.a[hero.id], J = (m: any, k: string, x = 0, y = 0, z = 0): V => A.joint(m, m.view.rig.idx[k], new V3(), x, y, z); A.party = party;
  const out = eyes.map(() => [] as Frame[]); let on = -1;
  for (let i = 0, end = Infinity; i * DT < end; i++) {
    let sdt = pass(C, DT); C.acc += sdt; while (C.acc >= DT) { C.acc -= DT; const q = C.stop; A.prev(); party.step(DT); S.step(DT, IDLE); S.events.length = 0; sdt -= blow(C, q); } A.update(sdt, C.acc * 60, CAM, i * DT, 900);
    const cue = show.step(DT); if (cue === 'react') break; if (cue === 'tape') end = i * DT + COVER; if (cue === 'hero') { on = i; for (const { D } of eyes) { D.heroId = hero.id; D.heroSide = party.side; D.top = REACH[party.clip] ?? 0; D.cut('hero'); } } if (on < 0) continue;
    const nose = J(a, 'head', 0, 0.08, 0.12), look = nose.clone().sub(J(a, 'head', 0, 0.08, 0)), upright = J(a, 'head', 0, 0.1).y - J(a, 'head').y > 0.075, thanked = party.friend && A.a[party.friend.id];
    eyes.forEach(({ cam, D }, v) => {
      D.update(DT, S, i * DT, C.ts); A.clearLens(cam, 1.7, hero.id); A.sight(cam, hero.id); const P = cam.position.clone(), x = P.x - a.x, z = P.z - a.z, was = out[v].at(-1), way = Math.atan2(x, z), limb = (m: any, L: typeof LIMB) => L.some(([p, r, w]) => seg(P, nose, J(m, p), J(m, r)) < w);
      const man = A.a.findIndex((m: any) => m !== a && m.view.root.visible && hypot(m.x - a.x, m.z - a.z) < 6 && limb(m, LIMB)), who = man < 0 ? '' : man > 21 ? 'hakem' : S.ps[man].team !== hero.team ? (S.ps[man].idx ? 'rakip' : 'kaleci') : S.ps[man] === party.friend ? 'pasör' : 'arkadaş';
      out[v].push({ t: (i - on) * DT, way, body: wrapPi(way - a.f), face: upright ? look.angleTo(P.clone().sub(nose)) : 0, round: was ? wrapPi(way - was.way) / DT : 0, by: who || goalFrame(P, nose), own: limb(a, ARMS), gone: !!thanked && !thanked.view.root.visible && inside(J(thanked, 'chest').project(cam)), note: `${hero.clip || 'koşu'}, golcü x ${a.x.toFixed(1)} z ${a.z.toFixed(1)}, kamera ${P.toArray().map((c) => c.toFixed(1)).join(' ')}` });
      for (const m of A.a) m.view.root.visible = true;
    });
  }
  A.party = null; return { clip, f: out };
}

/** match g, played by bot.js: every one of its goals is the next case */
function match(g: number, first: number): number {
  dice = new Rng(4100 + g); const foe = 1 + (g % 4), S = new Sim({ half: 80, difficulty: 0.76, seed: 910 + g * 7, human: true, style: STYLES[foe] }, [0.86, [0, 0.8, 0.76, 0.78, 0.76][foe]]), A = new Actors(S, TEAM, TEAM) as any, I = newInput(), game = (G.__game = { S, ctl: {} as { bot?: (I: Input) => void } }); (0, eval)(BOT); S.setPhase('kickoff');
  const luck = dice; dice = new Rng(9); const eyes = WINDOWS.map((aspect) => { const cam = new THREE.PerspectiveCamera(40, aspect, 0.1, 300); return { cam, D: new Director({ cam, post: { setDof() {} }, focusShadows() {} } as any, A) }; }); dice = luck; let on = false, last = '', n = 0;
  for (let t = 0; t < 60 * 400 && S.phase !== 'full' && !S.so; t++) {
    if (S.ball.shot && !on) A.sync(true); on = !!S.ball.shot; A.prev(); game.ctl.bot!(I); S.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; if (on) A.update(DT, 1, CAM, t * DT, 900);
    const e = S.events.find((e) => e.e === 'goal'); S.events.length = 0;
    if (e?.e === 'goal') {
      const kase = CASES[(first + n) % CASES.length], { lastMinute, time, shotFrom, lastShot } = S, score = [...S.score], end = Math.sign(S.ball.x); S.score[e.team] = kase.score[0]; S.score[1 - e.team] = kase.score[1]; S.lastMinute = !!kase.late; if (!kase.late && S.minute > 80) S.time *= 0.8;
      const { clip, f } = film(S, A, eyes, e, kase, first + n, last); last = clip; WINDOWS.forEach((aspect, v) => SHOTS.push({ match: g, goal: first + n, end, name: `${kase.name}, ${clip}`, aspect, f: f[v] }));
      Object.assign(S, { lastMinute, time, shotFrom, lastShot }); S.score[0] = score[0]; S.score[1] = score[1]; S.afterGoal((1 - e.team) as 0 | 1); on = false; n++;
    }
    if (S.phase === 'half') { if (S.next === 'shootout') break; S.nextHalf(); on = false; }
  }
  return n;
}
let goals = 0; for (let g = 0; g < MATCHES; g++) goals += match(g, goals);

// ------------------------------------------------------------------ what was seen
console.log(`${goals} gol, ${MATCHES} maç\n\n${'grup'.padEnd(26)} gol  gövde>80°  yüz>80°  yüz>60°  önü kapalı  kendi kolu  pasör yok  tur °/sn`);
const row = (name: string, L: Shot[]) => { const f = L.flatMap((s) => s.f), n = (is: (f: Frame) => boolean) => pc(f.filter(is).length, f.length); console.log(`${name.padEnd(26)} ${String(L.length).padStart(3)}  ${n((q) => Math.abs(q.body) > BACK).padStart(9)}  ${n((q) => q.face > BACK).padStart(7)}  ${n((q) => q.face > 60 * DEG).padStart(7)}  ${n((q) => !!q.by).padStart(10)}  ${n((q) => q.own).padStart(10)}  ${n((q) => q.gone).padStart(9)}${String(deg(f.reduce((m, q) => Math.max(m, Math.abs(q.round)), 0))).padStart(8)}`); };
for (const [i, aspect] of WINDOWS.entries()) { const w = SHOTS.filter((s) => s.aspect === aspect), tag = i ? '9:16' : '16:9'; row(`${tag} partycam maçları`, w.filter((s) => s.match < KNOWN)); row(`${tag} yeni maçlar`, w.filter((s) => s.match >= KNOWN)); row(`${tag} sağ kale`, w.filter((s) => s.end > 0)); row(`${tag} sol kale`, w.filter((s) => s.end < 0)); }

const WIDE = SHOTS.filter((s) => s.aspect === WINDOWS[0]), spans = (s: Shot, is: (f: Frame) => boolean) => s.f.reduce<Frame[][]>((L, f, i) => { if (is(f)) { if (i && is(s.f[i - 1])) L.at(-1)!.push(f); else L.push([f]); } return L; }, []);
/** every stretch of at least `least` pictures in which something is so, with its worst moment: enough to find it again in the match */
const list = (title: string, least: number, is: (f: Frame) => boolean, bad: (f: Frame) => number) => {
  console.log(`\n16:9, ${title}`); for (const s of WIDE) for (const L of spans(s, is)) { if (L.length < least) continue; const w = L.reduce((a, b) => (bad(b) > bad(a) ? b : a)); console.log(`  maç ${s.match} gol ${s.goal + 1} ${s.name}: ${L[0].t.toFixed(2)}-${L.at(-1)!.t.toFixed(2)} sn, en kötü ${w.t.toFixed(2)} sn gövde ${deg(w.body)}° yüz ${deg(w.face)}° ${w.by} ${w.note}`); }
};
list('gövdesi arkadan', 1, (f) => Math.abs(f.body) > BACK, (f) => Math.abs(f.body)); list('yüzü öteye dönük, 0,3 saniyeden uzun', 18, (f) => f.face > BACK, (f) => f.face); list('pasör kadrajdan silinmiş', 1, (f) => f.gone, () => 0); list('yüzünün önü kapalı', 1, (f) => !!f.by, () => 0);
