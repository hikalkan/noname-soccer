// node --experimental-transform-types tools/partycam.ts [maç] - gol sevincinin kamerası: bot.js'in oynadığı maçların golleri, app.ts'nin saati ve sırası, gerçek iskeletler; dikeyden ultra genişe altı pencere, yanında eski kamera
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import type { Clock } from '../src/game/actors.ts';
import { clamp, DEG, hypot, Rng, wrapPi } from '../src/core/math.ts';
import { Director } from '../src/game/director.ts';
import { F } from '../src/game/field.ts';
import { COVER, feeling, GREAT, openers, Party, REACH, Show, weight, type Goal, type Tone } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Input, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const T0 = Date.now(), DT = 1 / 60, G = globalThis as any, V3 = THREE.Vector3, CAM = new THREE.PerspectiveCamera(), IDLE = newInput(), MATCHES = +(process.argv[2] ?? 14); type V = THREE.Vector3;
let dice = new Rng(1), bad = 0; Math.random = () => dice.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); };
const at = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * u)] ?? 0, mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1);

// ------------------------------------------------------------------ the real Actors with real bones; only skin and canvas are left out, as in tools/cheer.ts
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors, blow, pass } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} };

// ------------------------------------------------------------------ what a goal may be: the score it makes, by how many they had been behind, the last minute, metres, and whether somebody has set it up
interface Case { name: string; tone: Tone; score: [number, number]; down: number; late?: boolean; dist?: number; pal?: boolean; own?: boolean }
const CASES: Case[] = [
  { name: 'son dakika 2-1', tone: 'late', score: [2, 1], down: 0, late: true }, { name: 'uzak şut', tone: 'far', score: [1, 0], down: 0, dist: 25 }, { name: 'asist', tone: 'pair', score: [1, 0], down: 0, pal: true }, { name: 'farkı kapama 1-2', tone: 'behind', score: [1, 2], down: 2 },
  { name: 'beraberlik', tone: 'level', score: [1, 1], down: 1 }, { name: 'tek başına', tone: 'plain', score: [2, 1], down: 0 }, { name: 'son dakika, asist', tone: 'late', score: [2, 1], down: 1, late: true, pal: true }, { name: 'son dakika 1-2', tone: 'behind', score: [1, 2], down: 2, late: true, pal: true },
  { name: 'asist, 3-0', tone: 'pair', score: [3, 0], down: 0, pal: true }, { name: 'teselli 1-4', tone: 'behind', score: [1, 4], down: 4 }, { name: 'uzak şut, asist', tone: 'far', score: [2, 1], down: 0, dist: 22, pal: true }, { name: 'kendi kalesine', tone: 'plain', score: [1, 0], down: 0, own: true },
];
/** old = the camera of before, which still takes the lap of honour: it is what the Director does without a Party */
interface Window { name: string; aspect: number; old?: boolean }
const WIDE: Window = { name: '16:9', aspect: 16 / 9 }, WINDOWS: Window[] = [{ name: '9:16', aspect: 9 / 16 }, { name: '3:4', aspect: 3 / 4 }, { name: '4:3', aspect: 4 / 3 }, WIDE, { name: '21:9', aspect: 21 / 9 }, { name: '32:9', aspect: 32 / 9 }, { name: 'eski 9:16', aspect: 9 / 16, old: true }, { name: 'eski 16:9', aspect: 16 / 9, old: true }];
/** head, hands and feet, metres above the joint */
const ENDS: [string, number][] = [['head', 0.24], ['handL', 0], ['handR', 0], ['footL', -0.08], ['footR', -0.08]];
/** what can stand in front of a face: from joint to joint, how thick */
const LIMB: [string, string, number][] = [['hips', 'chest', 0.15], ['chest', 'neck', 0.12], ['armL', 'armR', 0.09], ['head', 'head', 0.115], ...['L', 'R'].flatMap((s) => ([['arm', 'fore', 0.05], ['fore', 'hand', 0.04], ['thigh', 'shin', 0.085], ['shin', 'foot', 0.055]] as const).map(([a, b, r]): [string, string, number] => [a + s, b + s, r]))];
/** one frame: how near to the edge (1) the scorer and the man he thanks are, from which side of his face it is seen, radians, metres from him and above the grass, how much of the picture a man of 1.8 m takes there, standing or lying, degrees and centimetres per second or frame, and what goes wrong */
interface Frame { edge: number; pal: number; face: number; far: number; y: number; size: number; fov: number; turn: number; jump: number; zoom: number; out: boolean; front: boolean; gone: boolean; mask: boolean }
interface Shot { goal: number; match: number; win: Window; kase: Case; tone: Tone; clip: string; f: Frame[]; /** lens seen from the scorer, every half second */ path: V[] }
const SHOTS: Shot[] = [], BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'); let touched = 0, goals = 0, again = 0, cuts = 0;
const state = (S: Sim) => JSON.stringify([S.ball.x, S.ball.y, S.ball.z, S.rng.s, (dice as any).s, S.ps.map((p) => [p.x, p.z, p.vx, p.vz, p.face, p.clip, p.t])]);
/** metres between the lines e-p and a-b */
const seg = (e: V, p: V, a: V, b: V) => { const d1 = p.clone().sub(e), d2 = b.clone().sub(a), d3 = e.clone().sub(a), A = d1.dot(d1), E = d2.dot(d2), B = d1.dot(d2), c = d1.dot(d3), f = d2.dot(d3), n = A * E - B * B; let s = E < 1e-9 ? clamp(-c / A, 0, 1) : n > 1e-9 ? clamp((B * f - c * E) / n, 0, 1) : 0, t = E < 1e-9 ? 0 : (B * s + f) / E; if (t < 0 || t > 1) { t = clamp(t, 0, 1); s = clamp((B * t - c) / A, 0, 1); } return d3.addScaledVector(d1, s).addScaledVector(d2, -t).length(); };
type EyeOf = { win: Window; cam: THREE.PerspectiveCamera; D: Director };
const eye = (win: Window, A: any): EyeOf => { const cam = new THREE.PerspectiveCamera(40, win.aspect, 0.1, 300); return { win, cam, D: new Director({ cam, post: { setDof() {} }, focusShadows() {} } as any, A) }; };

/** one goal, the nth, told as app.ts tells it on a screen with 1/dt pictures a second, and seen through every window at once */
function film(S: Sim, A: any, eyes: EyeOf[], spare: EyeOf, e: Goal, kase: Case, n: number, last: string, dt: number): Omit<Shot, 'goal' | 'match'>[] {
  const near = (q: { x: number; z: number }, L: Pl[]) => L.filter((p) => p.idx && !p.off).sort((a, b) => hypot(a.x - q.x, a.z - q.z) - hypot(b.x - q.x, b.z - q.z)), by = kase.own ? near(S.ball, S.mates((1 - e.team) as 0 | 1))[0] : e.by.team === e.team ? e.by : S.mates(e.team)[9], g: Goal = { ...e, own: !!kase.own, by, dist: kase.dist ?? 11 };
  const hero = g.own ? near(S.ball, S.mates(e.team))[0] : by, big = weight(g, S, 1) >= GREAT, clip = S.rng.pick(openers(feeling(g, S, kase.down), big, hero.idx >= 9).filter((c) => c !== last)), pal = kase.pal ? near(hero, S.mates(e.team)).filter((p) => p !== hero)[n % 4] : null; S.shotFrom = g.dist; S.lastShot = { by, t: S.now };
  const party = new Party(S, hero, e.team, Math.sign(S.ball.x), clip, S.rng.chance(0.6) ? 'wings' : '', { pal, mood: feeling(g, S, kase.down), unlucky: g.own ? by : null }), show = new Show(big, g.own), C: Clock = { acc: 0, ts: 1, tsWant: 0.3, stop: 0.13, slow: 1.1, due: DT }; A.party = party;
  const J = (id: number, k: string, y = 0): V => { const q: V = A.joint(A.a[id], A.a[id].view.rig.idx[k], new V3()); q.y += y; return q; }, shots = eyes.map(({ win }) => ({ win, kase, tone: party.tone, clip, f: [] as Frame[], path: [] as V[] })), was = eyes.map(() => ({ dir: new V3(), pos: new V3(), step: new V3() })), body = A.a[hero.id], show22 = () => A.a.forEach((a: any) => (a.view.root.visible = true));
  const start = ({ D }: EyeOf) => { D.heroId = hero.id; D.heroSide = party.side; D.top = REACH[party.clip] ?? 0; D.cut('hero'); }, half = Math.round(0.5 / dt); let k = -1, both = 0;
  for (let i = 0, end = Infinity; i * dt < end; i++) {
    let sdt = pass(C, dt); C.acc += sdt; while (C.acc >= DT) { C.acc -= DT; const q = C.stop; A.prev(); party.step(DT); S.step(DT, IDLE); S.events.length = 0; sdt -= blow(C, q); } A.update(sdt, C.acc * 60, CAM, i * dt, 900);
    const cue = show.step(dt); if (cue === 'react') break; if (cue === 'tape') end = i * dt + COVER;
    if (cue === 'hero') { k = 0; eyes.forEach(start); let before = ''; for (let c = 0; c < 4; c++) { start(spare); spare.D.update(dt, S, i * dt, C.ts); const { position: P, fov } = spare.cam, now = [P.y, fov].map((x) => x.toFixed(3)).join(); if (now === before) again++; before = now; cuts++; } } if (k < 0) continue;
    const before = state(S), hips = J(hero.id, 'hips'), nose: V = A.joint(body, body.view.rig.idx.head, new V3(), 0, 0.08, 0.12), beside = !!pal && !!party.wits(pal.id)?.on && hypot(pal.x - hero.x, pal.z - hero.z) < 1.35; both = beside ? both + dt : 0;
    eyes.forEach(({ win, cam, D }, v) => {
      if (win.old) A.party = null; D.update(dt, S, i * dt, C.ts); A.party = party; const { f, path } = shots[v], w = was[v], P = cam.position; if (!Number.isFinite(P.x + P.y + P.z + cam.fov)) throw Error('kamera sayı değil');
      const edge = (id: number) => Math.max(...ENDS.map(([j, y]) => { const q = J(id, j, y); q.y = Math.max(0, q.y); q.project(cam); return Math.max(Math.abs(q.x), Math.abs(q.y)); })), seen = (id: number, y = 1.2) => { const q = J(id, 'chest').project(cam); return q.z < 1 && Math.abs(q.x) < 1.05 && Math.abs(q.y) < y; }, dir = cam.getWorldDirection(new V3()), step = P.clone().sub(w.pos), far = P.distanceTo(hips), old = f.at(-1);
      A.clearLens(cam, 1.7, hero.id); A.sight(cam, hero.id); const shown = (a: any) => a !== body && a.view.root.visible;
      f.push({
        edge: edge(hero.id), pal: both > 0.35 ? edge(pal!.id) : 0, face: wrapPi(Math.atan2(P.x - body.x, P.z - body.z) - body.f), far, y: P.y, size: 0.9 / far / Math.tan((cam.fov * DEG) / 2), fov: cam.fov,
        turn: old ? Math.acos(clamp(dir.dot(w.dir), -1, 1)) / DEG / dt : 0, jump: f.length > 1 ? step.distanceTo(w.step) * 100 : 0, zoom: old ? Math.abs(cam.fov - old.fov) / dt : 0, out: Math.abs(P.z) > 36.5 || Math.abs(P.x) > 55.5 || (Math.abs(P.x) > F.HX - 0.3 && Math.abs(P.z) < F.GW + 1),
        front: A.a.some((a: any, id: number) => shown(a) && id !== pal?.id && a.view.root.position.distanceTo(P) < far * 0.62 && seen(id, Infinity)), gone: !!pal && !A.a[pal.id].view.root.visible && seen(pal.id),
        mask: (win === WIDE || win === WINDOWS[0]) && A.a.some((a: any) => shown(a) && hypot(a.view.root.position.x - body.x, a.view.root.position.z - body.z) < 5 && LIMB.some(([p, q, r]) => seg(P, nose, A.joint(a, a.view.rig.idx[p], new V3()), A.joint(a, a.view.rig.idx[q], new V3())) < r)),
      });
      w.dir.copy(dir); w.pos.copy(P); w.step.copy(step); if (k % half === 0) path.push(P.clone().sub(body.view.root.position)); show22();
    }); if (state(S) !== before) touched++; k++;
  }
  A.party = null; return shots;
}

/** match g, played by bot.js; its goals are the cases from `first` on. most = after how many goals it is over */
function match(g: number, first: number, windows: Window[], dt = DT, most = Infinity): Shot[] {
  dice = new Rng(4100 + g); const foe = 1 + (g % 4), S = new Sim({ half: 80, difficulty: 0.76, seed: 910 + g * 7, human: true, style: STYLES[foe] }, [0.86, [0, 0.8, 0.76, 0.78, 0.76][foe]]), A = new Actors(S, TEAM, TEAM) as any, I = newInput(), game = (G.__game = { S, ctl: {} as { bot?: (I: Input) => void } }); (0, eval)(BOT); S.setPhase('kickoff');
  const luck = dice; dice = new Rng(9); const eyes = windows.map((w) => eye(w, A)), spare = eye(WIDE, A), out: Shot[] = []; dice = luck; let on = false, last = '', n = 0;
  for (let t = 0; t < 60 * 400 && S.phase !== 'full' && !S.so && n < most; t++) {
    if (S.ball.shot && !on) A.sync(true); on = !!S.ball.shot; A.prev(); game.ctl.bot!(I); S.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; if (on) A.update(DT, 1, CAM, t * DT, 900);
    const e = S.events.find((e) => e.e === 'goal'); S.events.length = 0;
    if (e?.e === 'goal') {
      const kase = CASES[(first + n) % CASES.length], { lastMinute, time, shotFrom, lastShot } = S, score = [...S.score]; S.score[e.team] = kase.score[0]; S.score[1 - e.team] = kase.score[1]; S.lastMinute = !!kase.late; if (!kase.late && S.minute > 80) S.time *= 0.8;
      for (const s of film(S, A, eyes, spare, e, kase, first + n, last, dt)) { out.push({ ...s, goal: first + n, match: g }); last = s.clip; }
      Object.assign(S, { lastMinute, time, shotFrom, lastShot }); S.score[0] = score[0]; S.score[1] = score[1]; S.afterGoal((1 - e.team) as 0 | 1); on = false; n++;
    }
    if (S.phase === 'half') { if (S.next === 'shootout') break; S.nextHalf(); on = false; }
  }
  return out;
}
const FIRST: number[] = []; for (let g = 0; g < MATCHES; g++) { FIRST[g] = goals; const L = match(g, goals, WINDOWS); SHOTS.push(...L); goals += L.length / WINDOWS.length; }
if (!goals) throw Error('hiç gol olmadı');

// ------------------------------------------------------------------ what it was like
const NEW = SHOTS.filter((s) => !s.win.old), MAIN = NEW.filter((s) => s.win === WIDE), PAST = SHOTS.filter((s) => s.win.old && s.win.aspect === WIDE.aspect), frames = (L: Shot[]) => L.flatMap((s) => s.f), all = (L: Shot[], k: 'edge' | 'pal' | 'far' | 'y' | 'turn' | 'jump' | 'zoom') => frames(L).map((f) => f[k]), share = (L: Shot[], is: (f: Frame) => boolean) => (100 * frames(L).filter(is).length) / frames(L).length, deg = (x: number) => Math.round(x / DEG);
console.log(`\n${goals} gol, ${MATCHES} maç\n\n${'pencere'.padEnd(10)} golcü kenar  pasör kenar  yüz>80°  dönüş °/sn  sıçrama cm  zoom °/sn  önde biri  pasör yok  boy en az`);
for (const w of WINDOWS) { const L = SHOTS.filter((s) => s.win === w), max = (k: 'edge' | 'pal' | 'turn' | 'jump' | 'zoom') => at(all(L, k), 1); console.log(`${w.name.padEnd(10)} ${max('edge').toFixed(2).padStart(11)}  ${max('pal').toFixed(2).padStart(11)}  ${share(L, (f) => Math.abs(f.face) > 1.4).toFixed(1).padStart(6)}%  ${max('turn').toFixed(0).padStart(10)}  ${max('jump').toFixed(1).padStart(10)}  ${max('zoom').toFixed(0).padStart(9)}  ${share(L, (f) => f.front).toFixed(1).padStart(8)}%  ${share(L, (f) => f.gone).toFixed(1).padStart(8)}%  ${(100 * Math.min(...frames(L).map((f) => f.size))).toFixed(0).padStart(8)}%`); }
console.log('\n16:9, ilk kare > son kare'); for (const s of MAIN) { const a = s.f[0], b = s.f.at(-1)!; console.log(`${String(s.goal + 1).padStart(3)} ${s.kase.name.padEnd(18)} ${s.tone.padEnd(7)} ${s.clip.padEnd(10)} yan ${String(deg(a.face)).padStart(4)}° > ${String(deg(b.face)).padStart(4)}°  yükseklik ${a.y.toFixed(2)} > ${b.y.toFixed(2)}  uzaklık ${a.far.toFixed(1)} > ${b.far.toFixed(1)}  boy %${(100 * a.size).toFixed(0)} > %${(100 * b.size).toFixed(0)}  açı ${a.fov.toFixed(0)}° > ${b.fov.toFixed(0)}°  zoom ${at(s.f.map((f) => f.zoom), 1).toFixed(0)}`); }

// ------------------------------------------------------------------ what has to be so
/** what makes two pictures of a scorer look different: 20 degrees, 0.3 m of height, 0.15 of the picture. Left and right are the same here */
const unlike = (a: Shot, b: Shot) => mean([0, 1, 2].map((t) => { const [p, q] = [a, b].map((s) => s.f[Math.min(s.f.length - 1, t * 60)]); return hypot((Math.abs(p.face) - Math.abs(q.face)) / (20 * DEG), (p.y - q.y) / 0.3, (p.size - q.size) / 0.15); }));
const next = (L: Shot[]) => L.flatMap((s, i) => (i && L[i - 1].match === s.match ? [unlike(L[i - 1], s)] : [])), now = next(MAIN), then = next(PAST), worst = (L: Shot[], of: (f: Frame) => number) => L.map((s) => ({ s, v: Math.max(...s.f.map(of)) })).reduce((a, b) => (b.v > a.v ? b : a)), who = ({ s, v }: { s: Shot; v: number }, d = 2) => `en çok ${v.toFixed(d)} (gol ${s.goal + 1}, ${s.win.name})`;
console.log('\nKadraj'); let w = worst(NEW, (f) => f.edge); ok('golcünün başı, elleri, ayakları her pencerede içeride', w.v < 1, who(w)); w = worst(NEW, (f) => f.pal); ok('yanına gelen pasör de bütünüyle içeride', w.v < 1, who(w));
ok('golcünün yüzü hiç kapanmaz', !frames(NEW).some((f) => f.mask)); ok('önünde duran, eskisinden çok değil', share(MAIN, (f) => f.front) <= share(PAST, (f) => f.front) + 1, `%${share(MAIN, (f) => f.front).toFixed(1)}, eskiden %${share(PAST, (f) => f.front).toFixed(1)}`);
/* a leap of 3 m has to fit into a tall window: there he was small before as well */ for (const old of WINDOWS.filter((o) => o.old)) { const [a, b] = [false, true].map((o) => 100 * Math.min(...frames(SHOTS.filter((s) => s.win.aspect === old.aspect && !!s.win.old === o)).map((f) => f.size))); ok(`en uzak anda da eskisinden pek küçük değil, ${old.name.slice(5)}`, a > 0.85 * b, `boy en az %${a.toFixed(0)}, eskiden %${b.toFixed(0)}`); } const turned = NEW.map((s) => ({ s, v: Math.max(...s.f.slice(-60).map((f) => Math.abs(f.face))) })).reduce((a, b) => (b.v > a.v ? b : a)); ok('son saniyede yüzü görünür', turned.v < 80 * DEG, `en çok ${deg(turned.v)}° (gol ${turned.s.goal + 1}, ${turned.s.win.name})`); ok('arkadan görünmez: 80 dereceden öte kare en çok %1', share(NEW, (f) => Math.abs(f.face) > 1.4) <= 1, `%${share(NEW, (f) => Math.abs(f.face) > 1.4).toFixed(2)}`);
console.log('Hareket'); w = worst(NEW, (f) => f.turn); ok('kamera savrulmaz: saniyede en çok 90 derece', w.v < 90, who(w, 0)); w = worst(NEW, (f) => f.jump); ok('sarsılmaz: bir kareden ötekine en çok 3,5 cm hız farkı', w.v < 3.5, who(w, 1)); w = worst(NEW, (f) => f.zoom); ok('zoom sıçramaz: saniyede en çok 40 derece', w.v < 40, who(w, 0));
ok('golcünün içinden geçmez, en yakın 2,8 m', at(all(NEW, 'far'), 0) > 2.8, `${at(all(NEW, 'far'), 0).toFixed(2)} m`); ok('çimin içine girmez, en alçak 0,5 m', at(all(NEW, 'y'), 0) > 0.5, `${at(all(NEW, 'y'), 0).toFixed(2)} m`); ok('kalede, ağda, tribünde değil', !frames(NEW).some((f) => f.out));
console.log('Çeşitlilik'); const odd = MAIN.find((s) => s.tone !== s.kase.tone && !(s.kase.pal && s.tone === 'plain')); ok('her gol kendi türünden anlatılır', !odd, odd ? `gol ${odd.goal + 1}: ${odd.kase.name} > ${odd.tone}` : ''); ok('aynı tür iki kez üst üste aynı açılmaz', again === 0, `${cuts} açılış, ${again} tekrar`);
if (now.length) ok('bir maçın ardışık golleri eskisinden en az iki kat farklı görünür', mean(now) > 2 * mean(then), `${mean(now).toFixed(2)}, eskiden ${mean(then).toFixed(2)}`); const tones = [...new Set(MAIN.map((s) => s.tone))]; for (const a of tones) for (const b of tones) if (a < b) { const d = mean(MAIN.filter((s) => s.tone === a).flatMap((s) => MAIN.filter((q) => q.tone === b).map((q) => unlike(s, q)))); if (d < 0.8) ok(`${a} ile ${b} birbirine benzemez`, false, d.toFixed(2)); }
console.log('Düzen'); ok('simülasyona ve zarlara dokunmaz', touched === 0); { let far = 0, note = ''; for (let g = 0; g < Math.min(3, MATCHES); g++) { const [a, b, c] = [30, 60, 144].map((fps) => match(g, FIRST[g], [WIDE], 1 / fps, 1)[0]); if (a) for (const o of [a, c]) o.path.forEach((p, i) => { const d = b.path[i] ? p.distanceTo(b.path[i]) : 0; if (d > far) { far = d; note = `gol ${b.goal + 1}, ${(i / 2).toFixed(1)} sn, ${o === a ? 30 : 144} fps`; } }); } ok('30, 60 ve 144 fps aynı yoldan gider, en çok 25 cm fark', far < 0.25, `${(far * 100).toFixed(0)} cm (${note})`); }
console.log(`\n${bad ? `${bad} HATA` : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exit(bad ? 1 : 0);
