// node --experimental-transform-types tools/defeat.ts - golü yiyen takım: kurulan goller (kendi kalesine, kaleciden dönen, yetişilmeyen, boş bırakılan adam), iki kalede de, kaleci ayaktayken ve yerdeyken, sıradan anda, son dakikada ve maç gitmişken;
// sonra botun gerçek maçları. Kim neye göre ne yapıyor, kalkmadan jest yapan var mı, hareketler kopya mı, kesiliyor mu, kimse kimseye ya da çime giriyor mu. Resimler: art/cache/defeat
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { crc32, deflateSync } from 'node:zlib';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { feeling, Party, type Goal } from '../src/game/highlight.ts';
import { plan } from '../src/game/keeper.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Input, type Pl } from '../src/game/types.ts';
import { CLIPS } from '../src/player/clips.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

type V = THREE.Vector3; type Body = Record<string, V>;
const G = globalThis as any, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, T0 = Date.now(), hyp = Math.hypot, cl = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x)); let dice = new Rng(1), thrown = 0, bad = 0; Math.random = () => { thrown++; return dice.next(); };
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); };
const at = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * u)] ?? NaN, pc = (n: number, all: number) => `${((100 * n) / (all || 1)).toFixed(0)}% (${n}/${all})`, cm = (x: number) => (x * 100).toFixed(0) + ' cm', plain = (c: string) => c.replace('_M', '');

// ------------------------------------------------------------------ gerçek iskeletler, yalnız deri ve tuval yok
const file = (n: string) => new URL('../public/assets/' + n, import.meta.url), PACK: any = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(file(n + '.json'), 'utf8'))]));
G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player'].bones), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera(), idle = newInput();

const LIMBS: [string, string, number][] = [['hips', 'chest', 0.13], ['chest', 'neck', 0.1], ['armL', 'armR', 0.07], ['neck', 'top', 0.085]], OWN = LIMBS.filter(([a]) => a !== 'armL');
for (const s of ['L', 'R']) for (const [a, b, r] of [['arm', 'fore', 0.045], ['fore', 'hand', 0.036], ['hand', 'tip', 0.03], ['thigh', 'shin', 0.07], ['shin', 'foot', 0.05]] as [string, string, number][]) LIMBS.push([a + s, b + s, r]);
const JOINTS = [...new Set(LIMBS.flatMap(([a, b]) => [a, b]))].filter((n) => !/^(top|tip)/.test(n)).concat('head'), UP = new V3(0, 1, 0), u = new V3(), v = new V3(), w = new V3();
function joints(A: any, p: Pl): Body {
  const a = A.a[p.id], I = a.view.rig.idx, J: Body = {}; for (const n of JOINTS) J[n] = A.joint(a, I[n], new V3());
  J.top = A.joint(a, I.head, new V3(), 0, 0.17, 0.02); J.tipL = A.joint(a, I.handL, new V3(), 0.11, -0.11); J.tipR = A.joint(a, I.handR, new V3(), -0.11, -0.11); return J;
}
/** iki uzvun arası */
function gap(p: V, q: V, a: V, b: V) {
  u.subVectors(q, p); v.subVectors(b, a); w.subVectors(p, a); const A = u.dot(u) || 1e-9, E = v.dot(v) || 1e-9, B = u.dot(v), c = u.dot(w), f = v.dot(w), n = A * E - B * B;
  let s = n > 1e-9 ? cl((B * f - c * E) / n) : 0, t = (B * s + f) / E; if (t < 0 || t > 1) { t = cl(t); s = cl((B * t - c) / A); } return w.addScaledVector(u, s).addScaledVector(v, -t).length();
}
const clash = (a: Body, b: Body) => { let m = 9; for (const [p, q, r] of LIMBS) for (const [x, y, z] of LIMBS) m = Math.min(m, gap(a[p], a[q], b[x], b[y]) - r - z); return m; };
const self = (J: Body) => Math.min(...['L', 'R'].flatMap((s) => OWN.map(([a, b, r]) => gap(J['hand' + s], J['tip' + s], J[a], J[b]) - r - 0.02)));
const flat = (a: V, b: V) => hyp(a.x - b.x, a.z - b.z), wide = (x: number, z: number, X: number, Z: number) => { const a = Math.atan2(x, z) - Math.atan2(X, Z); return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * DEG; };

// ------------------------------------------------------------------ bir gol, yiyenlerin gözünden
interface Frame { t: number; state: string; clip: string; ct: number; J: Body; eyes: V; own: Body; /** en alçak yeri */ low: number; yaw: number; v: number; up: number }
interface Man { p: Pl; wait: number; L: Frame[]; starts: { t: number; clip: string }[]; cuts: string[] }
interface Film { name: string; why: string; toll: string; foe: number; men: Man[]; gk: Man; /** kaleci gol olduğunda ayakta değildi */ late: boolean; ball: V[]; left: Pl | null; own: Pl | null; hand: number; deep: number; sunk: number; n: number; pure: boolean; end: string; /** en derin iç içe geçen iki kişi */ who?: string; how?: readonly [Kind, 0 | 1, (typeof TOLLS)[number], boolean, number]; skin?: { wp: number[]; wq: number[]; root: number[]; keeper: boolean }[][] }
const LASTS = 7, GRIM = /^(handshead|despair|g_head)$/ /* onları başkası düzeltiyor */;
function film(S: Sim, A: any, e: Goal, name: string, keep = false): Film {
  const foe = 1 - e.team, near = (to: { x: number; z: number }, team: number) => S.mates(team).filter((p) => p.idx).sort((a, b) => hyp(a.x - to.x, a.z - to.z) - hyp(b.x - to.x, b.z - to.z)), h = e.own ? near(S.ball, e.team)[0] : e.by, r = S.rng.s, k = thrown, gk = S.gk(foe), late = lies(gk);  const party = new Party(S, h, e.team, Math.sign(S.ball.x), 'roar', '', { pal: null, mood: feeling(e, S, 0), unlucky: e.own ? e.by : null }) as any; A.party = party;
  const men = S.mates(foe).map((p): Man => ({ p, wait: party.sad.find((g: any) => g.p === p).wait, L: [], starts: [], cuts: [] })), f: Film = { name, why: party.why, toll: party.toll, foe, men, gk: men.find((m) => m.p === gk)!, late, ball: [], left: near(h, foe)[0], own: e.own ? e.by : null, hand: 9, deep: 9, sunk: 0, n: 0, pure: thrown === k && S.rng.s === r, end: '', skin: keep ? [] : undefined };
  for (let t = 0; t < LASTS; t += DT) {
    const s = S.rng.s, k = thrown, was = men.map((m) => [m.p.clip, m.p.t, m.p.state] as const); A.prev(); party.step(DT); f.pure &&= S.rng.s === s && thrown === k; S.step(DT, idle); S.events.length = 0; A.update(DT, 1, CAM, t, 900); f.ball.push(A.ball.clone());
    men.forEach((m, i) => {
      const { p } = m, a = A.a[p.id], R = a.view.rig, root = a.view.root, J = joints(A, p), own: Body = {}, [clip, ct, state] = was[i], c = CLIPS[clip], g = party.sad.find((g: any) => g.p === p); for (const n in J) own[n] = J[n].clone().sub(root.position).applyAxisAngle(UP, -root.rotation.y);
      const shows = p.state === 'emote' ? p.clip : ''; if (state === 'emote' && clip !== p.clip) { if (c && ct < c.dur - 0.12 && !g.did) m.cuts.push(`${clip} ${ct.toFixed(2)}/${c.dur}`); } if (shows && (clip !== p.clip || p.t < ct)) m.starts.push({ t, clip: shows });
      m.L.push({ t, state: p.state, clip: shows, ct: p.t, J, own, eyes: new V3(0, 0, 1).applyQuaternion(R.wq[R.idx.head]).applyAxisAngle(UP, root.rotation.y), low: R.lowest(7) * root.scale.y, yaw: root.rotation.y, v: hyp(p.vx, p.vz), up: party.wits(p.id)?.up ?? 0 });
      const x = party.wits(p.id); if (x?.on && x.up > 0.95) { const q = joints(A, x.to), H = J[x.one ? 'handR' : 'handL']; f.hand = Math.min(f.hand, H.distanceTo(q.armL), H.distanceTo(q.armR)); }
    });
    if (f.skin) f.skin.push(men.map(({ p }) => { const a = A.a[p.id], R = a.view.rig, r = a.view.root; return { wp: R.wp.flatMap((q: V) => q.toArray()), wq: R.wq.flatMap((q: THREE.Quaternion) => q.toArray()), root: [r.position.x, r.position.z, r.rotation.y, r.scale.x, r.scale.y], keeper: !p.idx }; }));
    if (Math.round(t / DT) % 4 || t < 0.5) continue; const all = S.ps.filter((p) => !p.off && p.state === 'emote'), B = new Map<Pl, Body>(), J = (p: Pl) => B.get(p) ?? B.set(p, joints(A, p)).get(p)!, holds = (p: Pl, q: Pl) => { const w = party.wits(p.id); return !!w?.on && w.to === q; }; let m = 9;
    for (const p of all) for (const q of all) if (p.team === foe && p !== q && (q.team !== foe || q.id > p.id) && hyp(p.x - q.x, p.z - q.z) < 1.8 && !holds(p, q) && !holds(q, p)) { const d = clash(J(p), J(q)); if (d < f.deep && d < -0.06) f.who = `${cm(d)} ${name} t ${t.toFixed(2)}: ${[p, q].map((x) => `${x.team === foe ? 'yiyen' : 'atan'} ${x.idx} ${x.clip || 'yürür'} ${x.t.toFixed(2)} v ${hyp(x.vx, x.vz).toFixed(1)}`).join(' / ')} ara ${hyp(p.x - q.x, p.z - q.z).toFixed(2)}`; m = Math.min(m, d); }
    f.n++; f.deep = Math.min(f.deep, m); if (m < -0.03) f.sunk++;
  }
  A.party = null; f.end = S.ps.map((p) => `${p.x} ${p.z} ${p.face} ${p.clip} ${p.t}`).join(); return f;
}

// ------------------------------------------------------------------ kurulan goller
type Kind = 'own' | 'spill' | 'beaten' | 'loose'; const KINDS: Kind[] = ['own', 'spill', 'beaten', 'loose'], TOLLS = ['', 'late', 'lost'] as const;
const WORDS: Record<string, string> = { own: 'kendi kalesine', spill: 'kalecinin hatası', beaten: 'yetişilmez', loose: 'boş adam', '': 'belirsiz' }, WHEN: Record<string, string> = { '': 'sıradan an', late: 'son dakika', lost: 'maç gitmiş' };
/** kaleci çimde: ayakta uzattığı bacak ya da eller sayılmaz */
const lies = (p: Pl) => p.state === 'down' || (p.state === 'dive' && !!CLIPS[p.clip]?.free);
/** `foe` = golü yiyen takım. Topu ve adamları koyar, golü simülasyon verir; down = kaleci (ve bir savunmacı) o sırada yerde */
function setUp(kind: Kind, foe: 0 | 1, toll: (typeof TOLLS)[number], down: boolean, seed: number): any {
  dice = new Rng(seed); const R = new Rng(seed * 31 + 7), S = new Sim({ half: 80, difficulty: 0.76, seed, human: false, style: STYLES[1] }, [0.8, 0.8]) as any, team = (1 - foe) as 0 | 1, d = S.dir[foe], X = (m: number) => d * (m - F.HX) /* kaleden m metre */, gk = S.gk(foe) as Pl, by = S.mates(team)[9] as Pl, side = R.chance(0.5) ? 1 : -1, put = (p: Pl, m: number, z: number, look = -d) => { p.x = X(m); p.z = z; p.vx = p.vz = 0; p.face = Math.atan2(look, 0); };
  S.setPhase('play'); S.set = null; for (let i = 0; i < 60; i++) S.step(DT, idle); for (const p of S.ps) S.resetTo(p); S.setPhase('play'); S.set = null; const DF = [-9, -3, 3, 9];      // herkes önce bir saniye topu izler
  for (const p of S.ps as Pl[]) { const j = p.idx, z = p.idx < 5 ? DF[j - 1] : ((j % 4) - 1.5) * 9; if (p.team === foe) put(p, !j ? 1.6 : j < 5 ? 10 + R.range(-1, 1.5) : j < 9 ? 19 + R.range(-2, 5) : 45, (z || 0) + R.range(-1, 1), d); else put(p, !j ? 95 : j < 5 ? 48 + j : 17 + (j % 3) * 5 + R.range(-1, 1), (z || 0) * 0.8 + 2 + R.range(-1, 1)); }
  const man = S.mates(foe).filter((p: Pl) => p.idx)[2] as Pl, shot = (m: number, z: number, y: number, to: number, pace: number) => { put(by, m + 0.6, z); by.cool = 2; S.putBall(X(m), z); S.ball.last = by; S.ball.lastTeam = team; S.launch(-d * F.HX, y, to, hyp(m, to - z) / pace); S.ball.shot = { by, t: 0, on: false, fine: false, dist: m, pen: false }; S.lastShot = { by, t: S.now }; S.shotFrom = m; S.shotHow = 'shot'; S.sinceKick = 0; };
  if (kind === 'own') { const p = S.mates(foe)[2] as Pl; put(p, 3, side * 1.2); p.cool = 2; S.putBall(X(down ? 4 : 1.3), side * 1.1); Object.assign(S.ball, { vx: -d * (down ? 13 : 9), last: p, lastTeam: foe }); S.sinceKick = 0.2; if (down) put(p, 6, side * 1.2); put(gk, 1.4, side * (down ? -1.4 : 0.1), d); }
  else if (kind === 'beaten') { shot(22, side * R.range(3, 7), down ? R.range(1.2, 1.9) : R.range(2, 2.3), -side * (down ? R.range(2.7, 3.2) : R.range(0.4, 1.1)), R.range(29, 33)); put(man, 21, by.z + side * 1.4, d); }
  else if (kind === 'loose') { shot(R.range(8, 11), side * R.range(0, 4), R.range(0.3, 1.1), -side * (down ? R.range(2, 3) : R.range(0.7, 1.2)), R.range(20, 24)); for (const p of S.ps as Pl[]) if (p.team === foe && p.idx && hyp(p.x - by.x, p.z - by.z) < 5.5) p.z = by.z + (p.z < by.z ? -1 : 1) * (5.5 + p.idx * 0.4); }
  else { shot(17, side * 3, 0.4, side * 0.5, 16); put(man, 16.5, by.z + 1.4, d); S.putBall(X(1.2), side * 0.7); Object.assign(S.ball, { vx: -d * 7, last: gk, lastTeam: foe }); put(gk, 1.8, side * 0.2, d); }
  if (down) { S.knock(man, d * 1.5, 0.6, 0.8, true, null, true); if (kind === 'spill') { plan(S, gk, 0.04, X(1.6), 0.4, gk.z + side * 1.2, 'parry', true, 'low'); gk.save!.done = true; } }
  else gk.react = 9;      // görmedi bile: ayakta kalır
  const score: [number, number] = toll === 'late' ? [2, 1] : toll === 'lost' ? [0, 3] : [0, 0]; S.score[foe] = score[0]; S.score[team] = score[1]; S.lastMinute = toll === 'late'; S.events.length = 0; return S;
}
/** gole kadar oynar, `A` yoksa resimsiz */
function until(S: any, A: any): Goal | null { for (let i = 0; i < 110; i++) { A?.prev(); S.step(DT, idle); A?.update(DT, 1, CAM, i * DT, 900); const e = S.events.find((e: any) => e.e === 'goal'); S.events.length = 0; if (e) return e; } return null; }
/** önce resimsiz: istenen gol oluyor mu? */
function stage(kind: Kind, foe: 0 | 1, toll: (typeof TOLLS)[number], down: boolean, seed: number, keep = false): Film | null {
  const T = setUp(kind, foe, toll, down, seed), g = until(T, null); if (!g || g.team === foe || g.own !== (kind === 'own') || lies(T.gk(foe)) !== down) return null;
  const S = setUp(kind, foe, toll, down, seed), A = new Actors(S, TEAM, TEAM) as any; A.sync(true); const e = until(S, A); return e && film(S, A, e, `${WORDS[kind]}, ${WHEN[toll]}, ${foe ? 'konuk' : 'ev sahibi'}, ${down ? 'yerde' : 'ayakta'}`, keep);
}

// ------------------------------------------------------------------ ölçüler
const acts = (m: Man) => m.starts.map((s) => plain(s.clip)), first = (m: Man) => m.starts[0], risen = (m: Man) => { const i = m.L.findLastIndex((q, i) => q.state !== 'emote' && i < m.L.length - 1); return i < 0 ? 0 : m.L[i].t + DT; };
/** başının tepesi, metre */
const height = (q: Frame) => q.J.top.y;
/** baş topa kaç derece uzak */
const gaze = (f: Film, i: number) => { const q = f.gk.L[i], b = f.ball[i]; return q.eyes.angleTo(u.subVectors(b, q.J.head)) * DEG; };
const fastest = (m: Man) => { let x = 0, who = ''; for (let i = 1; i < m.L.length; i++) { const a = m.L[i - 1], b = m.L[i]; if (b.state !== 'emote' || a.state !== 'emote') continue; for (const n of JOINTS) { const d = a.own[n].distanceTo(b.own[n]) / DT; if (d > x) { x = d; who = `${n} ${b.clip || 'yürür'} ${b.ct.toFixed(2)}`; } } } return [x, who] as const; };
const spin = (m: Man) => Math.max(...m.L.slice(1).map((q, i) => { const a = q.yaw - m.L[i].yaw; return m.L[i].state === 'emote' && q.state === 'emote' ? Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) / DT : 0; }));
/** aynı hareket: eller başta ya da belde, ayakları serbest olsa da olmasa da */
const look = (c: string) => plain(c).replace('handshead', 'g_head').replace('handship', 'g_hips');

function report(name: string, all: Film[]) {
  const men = all.flatMap((f) => f.men), field = men.filter((m) => m.p.idx), gks = all.map((f) => f.gk), by = (w: string) => all.filter((f) => f.why === w); console.log(`\n${name}: ${all.length} gol (${KINDS.concat('' as Kind).map((k) => `${WORDS[k]} ${by(k).length}`).join(', ')}), kaleci ${all.filter((f) => f.late).length} kez yerde`);
  // 1. kaleci: topa bakar, kalkar, sonra konuşur
  const begun = all.filter((f) => first(f.gk)), up = begun.map((f) => { const s = first(f.gk), i = Math.round(s.t / DT), q = f.gk.L[i]; return { f, after: s.t - risen(f.gk), tall: height(q), hand: Math.min(q.J.handL.y, q.J.handR.y) }; });
  ok('her kaleci bir şey yapar', begun.length === all.length, pc(begun.length, all.length)); ok('kaleci kalkmadan jest yapmaz: o an başı ve elleri', up.every((x) => x.after >= 0.28 && x.tall > 1.45 && x.hand > 0.4), `en alçak baş ${cm(at(up.map((x) => x.tall), 0))}, el ${cm(at(up.map((x) => x.hand), 0))}, kalkalı en az ${at(up.map((x) => x.after), 0).toFixed(2)} s`);
  const early = men.filter((m) => m.p.idx && risen(m) > 0.3 && first(m)); ok('yere düşen savunmacı da', early.every((m) => { const q = m.L[Math.round(first(m).t / DT)]; return first(m).t - risen(m) >= 0.28 && height(q) > 1.4; }), `${early.length} adam, en alçak baş ${cm(at(early.map((m) => m.L[Math.round(first(m).t / DT)].J.top.y), 0))}`);
  const eyes = begun.filter((f) => f.why !== 'own' && (f.why !== 'loose' || f.toll === 'lost') /* ötekilerde önce birine sözü var */).map((f) => { let n = 0, m = 0; for (let i = Math.round(risen(f.gk) / DT); i < Math.round(first(f.gk).t / DT); i++) { n = gaze(f, i) < 40 ? n + 1 : 0; m = Math.max(m, n); } return m * DT; }); ok('ayakta, jestten önce gözü topta kalır, s', at(eyes, 0) > 0.2 && at(eyes, 0.5) > 0.4, `en az ${at(eyes, 0).toFixed(2)}, ortanca ${at(eyes, 0.5).toFixed(2)}`);
  const w = by('beaten').filter((f) => f.toll !== 'late' && first(f.gk) && !/sink/.test(first(f.gk).clip)).map((f) => { const s = first(f.gk), a = Math.round(s.t / DT) + 20, L: number[] = []; for (let i = a; i < Math.min(f.ball.length, a + 60); i++) if (!f.men.some((m) => m !== f.gk && flat(m.L[i].J.hips, f.gk.L[i].J.hips) < 1.6) /* yanına gelen arkadaşına bakar */) L.push(gaze(f, i)); return at(L, 0.5); }).filter((x) => x >= 0); if (w.length) ok('yetişemediği topu hareketi sürerken de izler, derece', at(w, 0.5) < 45 && at(w, 0.9) < 75, `ortanca ${at(w, 0.5).toFixed(0)}, %90 ${at(w, 0.9).toFixed(0)} (${w.length} gol)`);
  // 2. sebebe göre
  const told = by('loose').filter((f) => { const i = Math.round(first(f.gk).t / DT); return f.toll !== 'lost' && flat(f.gk.L[i].J.hips, f.men.find((m) => m.p === f.left)!.L[i].J.hips) > 2.2 /* burnunun dibindekine kol uzatılmaz */; }), points = told.map((f) => { const to = f.men.find((m) => m.p === f.left)!, L = f.gk.L.map((q, i) => ({ q, o: to.L[i] })).filter(({ q }) => q.clip.startsWith('g_point') && q.up > 0.9), off = L.map(({ q, o }) => { const s = q.clip.endsWith('_M') ? 'L' : 'R', a = q.J['arm' + s], h = q.J['tip' + s]; return wide(h.x - a.x, h.z - a.z, o.J.chest.x - a.x, o.J.chest.z - a.z); }); return { f, long: L.length * DT, off: at(off, 0.5), sorry: acts(to).includes('p_sorry') }; });
  if (told.length) { ok('boş bırakılan golcü: kaleci en yakın savunmacıyı gösterir', points.filter((x) => x.long > 0.35 && x.off < 15).length / points.length >= 0.9, `${pc(points.filter((x) => x.long > 0.35 && x.off < 15).length, points.length)}, kol ${at(points.map((x) => x.long), 0.5).toFixed(2)} s, sapma ${at(points.map((x) => x.off), 0.9).toFixed(0)}°`); console.log(`       o da elini kaldırır: ${pc(points.filter((x) => x.sorry).length, points.length)}`); }
  const only = all.filter((f) => f.why !== 'loose' || f.toll === 'lost'); ok('başka golde kimse suçlanmaz', only.every((f) => !acts(f.gk).includes('g_point')), pc(only.filter((f) => !acts(f.gk).includes('g_point')).length, only.length));
  const own = by('own'); if (own.length) ok('kendi kalesine atan: eli başında, kaleci ona el çırpar', own.every((f) => { const m = f.men.find((m) => m.p === f.own)!; return /^(handshead|g_head)$/.test(acts(m)[0]); }) && own.filter((f) => acts(f.gk).some((c) => /g_clap|handship/.test(c))).length === own.length, pc(own.filter((f) => acts(f.gk).includes('g_clap')).length, own.length));
  const err = by('spill').filter((f) => f.toll !== 'lost'); if (err.length) ok('kendi hatası: dizlerine çöker ya da başını tutar', err.every((f) => /^(sink|handshead|handship)$/.test(acts(f.gk)[0])), Object.entries(Object.groupBy(err, (f) => acts(f.gk)[0])).map(([c, L]) => `${c} ${L!.length}`).join(', '));
  const lost = all.filter((f) => f.toll === 'lost'), late = all.filter((f) => f.toll === 'late'); if (lost.length) ok('maç gitmişse kimse dizlerine çökmez', lost.every((f) => f.men.every((m) => !acts(m).includes('sink')))); const sunk = late.filter((f) => f.men.some((m) => acts(m).includes('sink'))).length; if (late.length >= 10) ok('son dakikada çöken olur', sunk > 0, pc(sunk, late.length)); else if (late.length) console.log(`       son dakikada çöken, ölçmeye yetmeyecek kadar az gol: ${pc(sunk, late.length)}`);
  // 3. kopya değil
  const kinds = all.map((f) => new Set(f.men.map((m) => first(m)?.clip).filter(Boolean).map((c) => look(c!))).size), echo = all.map((f) => { const L = f.men.flatMap((m) => m.starts); return Math.max(...L.map((a) => L.filter((b) => look(a.clip) === look(b.clip) && Math.abs(a.t - b.t) < 0.05).length)); }), same = all.map((f) => { let m = 0; for (let i = 0; i < f.ball.length; i += 6) { const n = new Map<string, number>(); for (const x of f.men) { const c = look(x.L[i].clip); if (c) n.set(c, (n.get(c) ?? 0) + 1); } m = Math.max(m, ...n.values()); } return m; }), start = all.map((f) => f.men.map((m) => first(m)?.t ?? 9).filter((t) => t < 9)), spread = start.map((L) => Math.max(...L) - Math.min(...L));
  ok('bir golde en az 4 ayrı hareket', at(kinds, 0.1) >= 4, `%10 ${at(kinds, 0.1)}, ortanca ${at(kinds, 0.5)}`); ok('aynı hareket aynı anda başlamaz', at(echo, 1) <= 2, `0.05 s içinde en çok ${at(echo, 1)} kişi`); ok('aynı anda aynı hareketi süren', at(same, 0.9) <= 3 && at(same, 1) <= 4, `%90 ${at(same, 0.9)}, en çok ${at(same, 1)} kişi`);
  ok('birer birer: ilk tepki / ilkinden sonuncusuna, s', at(start.map((L) => Math.min(...L)), 0.9) < 1.1 && at(start.map((L) => Math.min(...L)), 0) > 0.2 && at(spread, 0.5) > 1.4, `${at(start.map((L) => Math.min(...L)), 0).toFixed(2)}-${at(start.map((L) => Math.min(...L)), 1).toFixed(2)} / ortanca ${at(spread, 0.5).toFixed(2)}`);
  const caps = all.filter((f) => f.men.some((m) => m.p.idx === 6 && /^g_(clap|shout)$/.test(acts(m)[0] ?? ''))); console.log(`       kaptan seslenir, biri ona döner: ${pc(caps.length, all.length)}; omza el: ${pc(all.filter((f) => f.hand < 0.19).length, all.length)}`);
  // 4. kesilmez, zıplamaz, gömülmez
  const cuts = men.flatMap((m) => m.cuts); ok('hiçbir hareket yarıda kesilmez', !cuts.length, cuts.slice(0, 4).join(', ')); const over = Math.max(...men.flatMap((m) => m.L.filter((q) => CLIPS[q.clip] && !CLIPS[q.clip].loop).map((q) => q.ct - CLIPS[q.clip].dur))); ok('hiçbiri sonunda donup kalmaz, s', over < 0.13, over.toFixed(2));
  const fast = men.map(fastest).sort((a, b) => b[0] - a[0]); ok('hiçbir eklem sıçramaz, m/s', fast[0][0] < 21, `${fast[0][0].toFixed(1)}: ${fast[0][1]}`); const turns = men.map(spin); ok('kimse fırıl dönmez, rad/s', at(turns, 1) < 12.1 /* bedenin kendi sınırı 12 */, at(turns, 1).toFixed(1));
  const low = men.flatMap((m) => m.L.filter((q) => q.state === 'emote')), deep = low.reduce((a, b) => (b.low < a.low ? b : a)); ok('kimse çime gömülmez', deep.low > -0.05, `${cm(deep.low)}: ${deep.clip || 'yürür'} ${deep.ct.toFixed(2)}`);
  const hands = low.filter((q) => q.clip && !GRIM.test(plain(q.clip))), worst = hands.reduce((a, b) => (self(b.J) < self(a.J) ? b : a)); ok('eli kendi gövdesine ve yüzüne girmez', self(worst.J) > -0.03, `${cm(self(worst.J))}: ${worst.clip} ${worst.ct.toFixed(2)}`);
  ok('iki kişi iç içe geçmez', all.reduce((a, f) => a + f.sunk, 0) / all.reduce((a, f) => a + f.n, 0) < 0.015 && Math.min(...all.map((f) => f.deep)) > -0.1, `en derin ${all.reduce((a, b) => (b.deep < a.deep ? b : a)).who ?? cm(Math.min(...all.map((f) => f.deep)))}`); ok('Math.random ve maçın zarı ellenmez', all.every((f) => f.pure));
  // 5. yeni hareketler
  const sinks = men.filter((m) => acts(m).includes('sink')).map((m) => { const L = m.L.filter((q) => plain(q.clip) === 'sink'), a = L.filter((q) => q.ct > 1.9 && q.ct < 2.5), z = m.L.find((q) => q.t > L.at(-1)!.t + 0.4); return { palm: Math.max(...a.map((q) => Math.min(q.J.handL.y, q.J.handR.y))), hip: Math.min(...L.map((q) => q.J.hips.y)), up: z ? z.J.top.y : 9 }; }); if (sinks.length) ok('çöken, avucunu çime basıp kalkar', sinks.every((x) => x.palm < 0.14 && x.up > 1.4), `${sinks.length} kez, bilek en yüksek ${cm(at(sinks.map((x) => x.palm), 1))}, kalça en alçak ${cm(at(sinks.map((x) => x.hip), 0.5))}, sonra baş ${cm(at(sinks.map((x) => x.up), 0))}`);
  const stoops = low.filter((q) => plain(q.clip) === 'winded' && q.ct > 0.7 && q.ct < 1.8), knee = stoops.map((q) => Math.max(...['L', 'R'].map((s) => gap(q.J['hand' + s], q.J['tip' + s], q.J['shin' + s], u.copy(q.J['shin' + s]).lerp(q.J['thigh' + s], 0.35).clone())))); if (stoops.length) ok('dizine dayananın elleri dizinde', at(knee, 0.9) < 0.13 && at(knee, 0) > 0.03, `kemiğe ${cm(at(knee, 0))}-${cm(at(knee, 0.9))}`);
  const n = (L: Man[]) => { const c = new Map<string, number>(); for (const m of L) for (const s of acts(m)) c.set(s, (c.get(s) ?? 0) + 1); return [...c].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '); }; console.log(`       kaleci jeste başlar: ortanca ${at(begun.map((f) => first(f.gk).t), 0.5).toFixed(2)}, %90 ${at(begun.map((f) => first(f.gk).t), 0.9).toFixed(2)} s\n       kaleci: ${n(gks)}\n       ötekiler: ${n(field)}`);
}

// ------------------------------------------------------------------ resim: gerçek deri, tarayıcısız (tools/miss.ts gibi)
const SKIN = Object.fromEntries(['player', 'keeper'].map((n) => { const m = PACK[n], d = readFileSync(file(n + '.bin')), buf = d.buffer.slice(d.byteOffset, d.byteOffset + d.length), g = (k: string, T: any) => { const a = m['lod1.' + k]; return new T(buf, a.o, a.n * a.c); }; return [n, { p: g('position', Float32Array), si: g('skinIndex', Uint8Array), sw: g('skinWeight', Uint8Array), rg: g('region', Uint8Array), ix: g('index', Uint32Array) }]; }));
/** her satır bir adam, her sütun bir an: çaprazdan, hep ona dönük */
function sheet(name: string, rows: { f: Film; m: Man; times: number[] }[], W = 190, H = 230) {
  const C = Math.max(...rows.map((r) => r.times.length)), w = C * W, h = rows.length * H, rgb = new Uint8Array(w * h * 3).fill(40), z = new Float32Array(w * h).fill(1e9), COL = [[196, 150, 120], [60, 110, 200], [28, 34, 60], [40, 80, 170], [225, 225, 230], [250, 250, 250], [245, 245, 245], [250, 250, 250]];
  rows.forEach(({ f, m, times }, r) => times.forEach((t, c) => {
    const i = Math.min(f.skin!.length - 1, Math.round(t / DT)), q = f.skin![i][f.men.indexOf(m)], M = SKIN[q.keeper ? 'keeper' : 'player'] as any, B = PACK[q.keeper ? 'keeper' : 'player'].bones as { j: number[] }[], n = M.p.length / 3, O = new Float32Array(n * 3), Q = B.map((_, i) => new THREE.Quaternion(...(q.wq.slice(i * 4, i * 4 + 4) as [number, number, number, number]))), k = H / 2.15, ca = Math.cos(0.75), sa = Math.sin(0.75), hx = q.wp[0], hz = q.wp[2];
    for (let i = 0; i < n; i++) { w3.set(0, 0, 0); for (let j = 0; j < 4; j++) { const g = M.sw[i * 4 + j] / 255; if (!g) continue; const b = M.si[i * 4 + j], J = B[b].j; v.set(M.p[i * 3] - J[0], M.p[i * 3 + 1] - J[1], M.p[i * 3 + 2] - J[2]).applyQuaternion(Q[b]); w3.x += g * (v.x + q.wp[b * 3]); w3.y += g * (v.y + q.wp[b * 3 + 1]); w3.z += g * (v.z + q.wp[b * 3 + 2]); } const x = w3.x - hx, y = w3.z - hz; O[i * 3] = c * W + W / 2 + (x * ca - y * sa) * k; O[i * 3 + 1] = r * H + H - 22 - w3.y * k + (x * sa + y * ca) * k * 0.12; O[i * 3 + 2] = -(x * sa + y * ca); }
    for (let x = c * W; x < c * W + W - 2; x++) for (let y = r * H; y < r * H + H - 2; y++) rgb.set(y > r * H + H - 44 ? [58, 110, 52] : [70, 78, 96], (y * w + x) * 3);
    for (let i = 0; i < M.ix.length; i += 3) {
      const [a, b, d] = [M.ix[i], M.ix[i + 1], M.ix[i + 2]], [x0, y0, z0, x1, y1, z1, x2, y2, z2] = [a, b, d].flatMap((j) => [O[j * 3], O[j * 3 + 1], O[j * 3 + 2]]), S = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(S) < 1e-6) continue; const N = u.set(x1 - x0, y1 - y0, (z1 - z0) * k).cross(v.set(x2 - x0, y2 - y0, (z2 - z0) * k)).normalize(), lit = 0.45 + 0.35 * Math.abs(N.z) + 0.25 * Math.abs(N.y), col = COL[M.rg[d * 4]] ?? COL[0];
      for (let y = Math.max(r * H, Math.ceil(Math.min(y0, y1, y2))); y <= Math.min(r * H + H - 3, Math.max(y0, y1, y2)); y++) for (let x = Math.max(c * W, Math.ceil(Math.min(x0, x1, x2))); x <= Math.min(c * W + W - 3, Math.max(x0, x1, x2)); x++) { const p = ((x1 - x) * (y2 - y) - (x2 - x) * (y1 - y)) / S, e = ((x2 - x) * (y0 - y) - (x0 - x) * (y2 - y)) / S, o = 1 - p - e; if (p < -1e-4 || e < -1e-4 || o < -1e-4) continue; const D = p * z0 + e * z1 + o * z2, i = y * w + x; if (D >= z[i]) continue; z[i] = D; for (let n = 0; n < 3; n++) rgb[i * 3 + n] = cl(col[n] * lit, 0, 255); }
    }
  }));
  const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) raw.set(rgb.subarray(y * w * 3, (y + 1) * w * 3), y * (w * 3 + 1) + 1); const part = (t: string, d: Buffer) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc32(b) >>> 0, b.length + 4); return o; }, I = Buffer.alloc(13); I.writeUInt32BE(w, 0); I.writeUInt32BE(h, 4); I.set([8, 2, 0, 0, 0], 8);
  const dir = new URL('../art/cache/defeat/', import.meta.url); mkdirSync(dir, { recursive: true }); writeFileSync(new URL(name + '.png', dir), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', I), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))]));
}
const w3 = new V3();

// ------------------------------------------------------------------ 1. kurulan goller
const staged: Film[] = []; let tried = 0;
for (const kind of KINDS) for (const toll of TOLLS) for (const foe of [0, 1] as const) for (const down of [false, true]) for (let n = 0, seed = 100; n < 2 && seed < 140; seed++) { tried++; const how = [kind, foe, toll, down, seed + (down ? 50 : 0) + foe * 400] as const, f = stage(...how); if (f) { f.how = how; staged.push(f); n++; } }
console.log(`${staged.length} gol kuruldu, ${tried} denemede, ${((Date.now() - T0) / 1000).toFixed(0)} s`);
{ const hit = (k: string) => staged.filter((f) => f.name.startsWith(WORDS[k])); console.log('\nNEDEN'); for (const k of KINDS) { const L = hit(k); ok(`${WORDS[k]}: iki takımda, ayakta ve yerde, oyun da öyle anlar`, [0, 1].every((t) => [true, false].every((d) => L.some((f) => f.foe === t && f.late === d))) && L.every((f) => f.why === k), `${pc(L.filter((f) => f.why === k).length, L.length)}${L.filter((f) => f.why !== k).slice(0, 3).map((f) => `, ${f.name}: ${f.why}`).join('')}`); } }
for (const foe of [0, 1]) report(foe ? 'KURULAN, GOLÜ KONUK YİYOR' : 'KURULAN, GOLÜ EV SAHİBİ YİYOR', staged.filter((f) => f.foe === foe)); report('KURULAN, KALECİ YERDEYKEN', staged.filter((f) => f.late));
{ const some = KINDS.map((k) => staged.findLast((f) => f.why === k)!), same = some.filter((f) => f && stage(...f.how!)?.end === f.end); ok('aynı gol iki kez aynı oynanır', same.length === KINDS.length, `${same.length}/${KINDS.length}`); }

// ------------------------------------------------------------------ 2. gerçek maçlar
const real: Film[] = [], BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');
for (let g = 0; g < 16; g++) {
  dice = new Rng(4100 + g); const foe = 1 + (g % 4), S = new Sim({ half: 80, difficulty: 0.76, seed: 910 + g * 7, human: true, style: STYLES[foe] }, [0.86, [0, 0.8, 0.76, 0.78, 0.76][foe]]), A = new Actors(S, TEAM, TEAM), I = newInput(), game = (G.__game = { S, ctl: {} as { bot?: (I: Input) => void } }); (0, eval)(BOT); S.setPhase('kickoff'); let on = false;
  for (let t = 0; t < 60 * 400 && S.phase !== 'full' && !S.so; t++) {
    if (S.ball.shot && !on) A.sync(true); on = !!S.ball.shot; A.prev(); game.ctl.bot!(I); S.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; if (on) A.update(DT, 1, CAM, t * DT, 900); const e = S.events.find((e) => e.e === 'goal'); S.events.length = 0;
    if (e?.e === 'goal') { if (!on) A.sync(true); const r = S.rng.s; real.push(film(S, A, e, `maç ${g}`)); S.rng.s = r; S.afterGoal((1 - e.team) as 0 | 1); on = false; } if (S.phase === 'half') { if (S.next === 'shootout') break; S.nextHalf(); on = false; }
  }
}
report('GERÇEK MAÇLAR', real);
// ------------------------------------------------------------------ 3. bakılacak resimler
{
  const rows: { f: Film; m: Man; times: number[] }[] = [], from = (m: Man, c: string, L: number[]) => { const s = m.starts.find((s) => plain(s.clip) === c); return s && L.map((x) => s.t + x); }, want: [string, Kind, (typeof TOLLS)[number], number[]][] = [['sink', 'spill', 'late', [0.3, 0.62, 0.96, 1.13, 1.8, 2.2, 2.5, 2.68, 2.88, 3.2]], ['winded', 'beaten', 'late', [0, 0.25, 0.5, 1, 1.45, 1.85, 2.1, 2.4, 2.65, 2.9]], ['g_hip', 'beaten', 'lost', [0, 0.25, 0.5, 1, 1.4, 1.8, 2.1, 2.5, 2.8, 3]], ['g_face', 'beaten', '', [0, 0.2, 0.42, 0.6, 0.8, 0.95, 1.12, 1.3, 1.5, 1.7]], ['g_point', 'loose', '', [-0.8, -0.5, -0.2, 0, 0.2, 0.5, 0.8, 1.1, 1.5, 2]]];
  for (const [c, kind, toll, L] of want) for (const gk of c === 'g_point' ? [true] : [false, true]) for (let seed = 100, hit = false; seed < 125 && !hit; seed++) { const f = stage(kind, (seed % 2) as 0 | 1, toll, false, seed, true), m = f?.men.find((m) => !m.p.idx === gk && from(m, c, L)); if (f && m) { rows.push({ f, m, times: from(m, c, L)! }); hit = true; } } sheet('hareketler', rows);
}
console.log(`${bad ? `\n${bad} HATA` : '\nhepsi tamam'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exit(bad ? 1 : 0);
