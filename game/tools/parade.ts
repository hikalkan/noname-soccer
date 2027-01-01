// node tools/parade.ts - the walk-out, the salute, the handshakes and the three switches without a browser: the real scenes on the real skeletons. Who stands in whom, which boot slides, do the palms meet, what is in the picture, and is the match afterwards the same as without
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { widen } from '../src/game/follow.ts';
import { Show } from '../src/game/highlight.ts';
import { Level, Salute, Scene, WalkOut } from '../src/game/parade.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { CLIPS, sampleClip } from '../src/player/clips.ts';
import { newPose, Rig } from '../src/player/pose.ts';
import { PARTS, Presentation } from '../src/presentation.ts';

const G = globalThis as any, V3 = THREE.Vector3, DT = 1 / 60, hyp = Math.hypot, t0 = Date.now(); let R = new Rng(7), bad = 0; Math.random = () => R.next();
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
// the real Actors with real bones; only skin and canvas are left out, as in tools/contacts.ts
G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} };
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); }, cm = (x: number) => (x * 100).toFixed(1) + ' cm', pc = (x: number) => Math.round(x * 100) + '%';

type V = THREE.Vector3;
/** his limbs from joint to joint, and how thick they are */
const LIMB: [string, string, number][] = [['hips', 'chest', 0.13], ['chest', 'neck', 0.1], ['armL', 'armR', 0.07], ['head', 'top', 0.1], ...['L', 'R'].flatMap((s) => [['arm', 'fore', 0.045], ['fore', 'hand', 0.036], ['hand', 'tip', 0.03], ['thigh', 'shin', 0.07], ['shin', 'foot', 0.05]].map(([a, b, r]) => [a + s, b + s, r] as [string, string, number]))];
const d1 = new V3(), d2 = new V3(), d3 = new V3(), cl = (x: number) => Math.max(0, Math.min(1, x));
/** how near two limbs come to each other */
const gap = (p: V, q: V, a: V, b: V) => { d1.subVectors(q, p); d2.subVectors(b, a); d3.subVectors(p, a); const A = d1.dot(d1) || 1e-9, E = d2.dot(d2) || 1e-9, B = d1.dot(d2), c = d1.dot(d3), f = d2.dot(d3), n = A * E - B * B; let s = n > 1e-9 ? cl((B * f - c * E) / n) : 0, t = (B * s + f) / E; if (t < 0 || t > 1) { t = cl(t); s = cl((B * t - c) / A); } return d3.addScaledVector(d1, s).addScaledVector(d2, -t).length(); };
type Joints = Record<string, V>;

interface Seen { t: number; shot: number; J: Joints[]; ball: V; cam: THREE.PerspectiveCamera | null }
interface Log { near: number; nearAt: string; clash: number; clashAt: string; out: number; slip: number[]; jump: number; lens: number; lensAt: string; top: number; seen: Seen[]; turn: number }
/** plays a scene through on real bodies. `look` gets every picture that is on the screen */
function run(make: (s: Sim) => Scene, secs: number, seed: number, off: number[] = [], aspect = 16 / 9, after = false): Log & { scene: Scene; sim: Sim } {
  R = new Rng(seed); const s = new Sim({ half: 110, difficulty: 0.76, seed, human: true }, [0.8, 0.8]); for (const i of off) s.ps[i].off = true; if (after) s.setPhase('full'); const scene = make(s), A = new Actors(s, TEAM, TEAM), cam = new THREE.PerspectiveCamera(), idle = newInput(); A.stage = scene; A.sync(true);
  const log: Log = { near: 9, nearAt: '', clash: 9, clashAt: '', out: 0, slip: [], jump: 0, lens: 9, lensAt: '', top: 0, seen: [], turn: 0 }, boots: (V | null)[] = Array(50).fill(null), was = new Map<number, [number, number, number]>(), pair = new Map<number, number>(); for (const m of scene.men) if (m.mate >= 0) pair.set(m.id, m.mate);
  for (let i = 0; i < secs * 60; i++) {
    A.prev(); s.step(DT, idle); s.events.length = 0; scene.step(DT); A.update(DT, 1, cam, i * DT, 900); const e = scene.eye(), J: Joints[] = []; let c: THREE.PerspectiveCamera | null = null; if (e) { c = new THREE.PerspectiveCamera(e.fov * widen(aspect), aspect, 0.1, 300); c.position.set(e.p.x, e.p.y, e.p.z); c.lookAt(e.l.x, e.l.y, e.l.z); c.updateMatrixWorld(); }
    for (const m of scene.men) {
      const a = A.a[m.id], I = a.view.rig.idx, P: Joints = {}; for (const n in I) P[n] = A.joint(a, I[n], new V3()); P.top = A.joint(a, I.head, new V3(), 0, 0.17, 0.02); P.tipL = A.joint(a, I.handL, new V3(), 0.11, -0.11, 0); P.tipR = A.joint(a, I.handR, new V3(), -0.11, -0.11, 0); P.palmL = A.joint(a, I.handL, new V3(), 0.055, -0.055, 0); P.palmR = A.joint(a, I.handR, new V3(), -0.055, -0.055, 0); P.nose = A.joint(a, I.head, new V3(), 0, 0.08, 0.12); J[m.id] = P;
      if (Math.abs(m.x) > 55.6 || Math.abs(m.z) > 36.6) log.out++; const v = hyp(m.vx, m.vz), w = was.get(m.id); log.top = Math.max(log.top, v); if (w) { log.jump = Math.max(log.jump, hyp(m.x - w[0], m.z - w[1]) - v * DT); log.turn = Math.max(log.turn, Math.abs(Math.atan2(Math.sin(m.f - w[2]), Math.cos(m.f - w[2]))) / DT); } was.set(m.id, [m.x, m.z, m.f]);
      for (const q of [0, 1]) { const f = a.ft[q], k = m.id * 2 + q, b = A.joint(a, I[q ? 'footR' : 'footL'], new V3(), 0, -0.045, -0.02), o = boots[k], flat = f.lock && Math.abs(f.pit) < 0.05; if (flat && o && i > 20) log.slip.push(hyp(b.x - o.x, b.z - o.z) / DT); boots[k] = flat ? b : null; }
    }
    for (const a of scene.men) for (const b of scene.men) {
      if (b.id <= a.id) continue; const d = hyp(a.x - b.x, a.z - b.z); if (d < log.near && pair.get(a.id) !== b.id) { log.near = d; log.nearAt = `${a.id}-${b.id} t${scene.t.toFixed(2)}`; } if (d > 1.9 || i % 4) continue;
      const shake = !!a.grasp && !!b.grasp && pair.get(a.id) === b.id; for (const [p, q, r] of LIMB) for (const [x, y, z] of LIMB) { if (shake && /^(fore|hand)R/.test(p) && /^(fore|hand)R/.test(x)) continue; const g = gap(J[a.id][p], J[a.id][q], J[b.id][x], J[b.id][y]) - (r + z) * 1.1; if (g < log.clash) { log.clash = g; log.clashAt = `${a.id} ${p} - ${b.id} ${x} t${scene.t.toFixed(2)}`; } }
    }
    if (c) for (const m of scene.men) for (const n of ['head', 'chest', 'hips', 'handL', 'handR']) { const d = J[m.id][n].distanceTo(c.position); if (d < log.lens) { log.lens = d; log.lensAt = `${m.id} t${scene.t.toFixed(2)}`; } }
    log.seen.push({ t: scene.t, shot: scene.shot, J, ball: A.ball.clone(), cam: c });
  } return { ...log, scene, sim: s };
}
const at = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * u)] ?? 0, v = new V3(), see = (c: THREE.PerspectiveCamera, p: V) => { v.copy(p).project(c); return v.z > 1 ? [9, 9] : [v.x, v.y]; }, inside = (c: THREE.PerspectiveCamera, p: V, k = 1) => { const [x, y] = see(c, p); return Math.abs(x) < k && Math.abs(y) < k; };
/** his face as the lens sees it: 1 = straight at it, 0 = from the side */
const facing = (c: THREE.PerspectiveCamera, J: Joints) => { const f = new V3().subVectors(J.nose, J.head).setY(0).normalize(), l = new V3().subVectors(c.position, J.head).setY(0).normalize(); return f.dot(l); };
/** what is true of every scene */
const common = (n: string, L: Log[]) => {
  const worst = (k: 'near' | 'clash' | 'lens') => L.reduce((a, b) => (b[k] < a[k] ? b : a)); const N = worst('near'), C = worst('clash'), E = worst('lens'), slip = L.flatMap((l) => l.slip);
  ok(`${n}: herkesin yeri var`, N.near > 0.72, `en yakın ${N.near.toFixed(2)} m (${N.nearAt})`); ok(`${n}: kimsenin kolu bacağı başkasının içinde değil`, C.clash > -0.02, `en dar ${cm(C.clash)} (${C.clashAt})`); ok(`${n}: herkes panoların içinde`, L.every((l) => !l.out)); ok(`${n}: basan ayak kaymaz`, slip.reduce((a, b) => a + b, 0) / slip.length < 0.12 && at(slip, 0.99) < 0.9, `ortalama ${(slip.reduce((a, b) => a + b, 0) / slip.length).toFixed(3)} m/s, %99 ${at(slip, 0.99).toFixed(2)}`);
  ok(`${n}: kimse sıçramaz, kendi etrafında fırıldamaz`, L.every((l) => l.jump < 0.004 && l.turn < 14), `dönüş en çok ${Math.max(...L.map((l) => l.turn)).toFixed(1)} rad/s, hız ${Math.max(...L.map((l) => l.top)).toFixed(1)} m/s`); ok(`${n}: mercek kimsenin içinden geçmez`, E.lens > 1.5, `en yakın ${E.lens.toFixed(2)} m (${E.lensAt})`);
};
/** the scoreboard stays on after the match, at the top on the left: no head may be under it */
const board = (n: string, L: Log[]) => { const under = L.flatMap((l) => l.seen).filter((q) => q.cam && q.J.some((J) => { const [x, y] = see(q.cam!, J.top); return x < -0.3 && x > -1 && y > 0.8 && y < 1.1; })).length; ok(`${n}: skorbord kimsenin başına binmez`, !under, `${under} kare`); };
const SEEDS = [3, 911, 20482];

// ---------------------------------------------------------------- the hands as they are drawn
console.log('1. Eller'); { const rig = new Rig(BONES.player), P = newPose(), palm = (n: string, x: number) => new V3(x, -0.055, 0).applyQuaternion(rig.wq[rig.idx[n]]).add(rig.wp[rig.idx[n]]); for (const n of ['p_clap', 'p_over']) { const c = CLIPS[n], d: number[] = []; let y = 0; for (let t = 0; t < c.dur; t += 0.01) { rig.apply(sampleClip(c, t, P)); const l = palm('handL', 0.055), r = palm('handR', -0.055); d.push(l.distanceTo(r)); if (d.at(-1) === Math.min(...d)) y = (l.y + r.y) / 2; } ok(`${n}: avuçlar buluşur, içinden geçmez, sonra açılır`, Math.min(...d) > 0.03 && Math.min(...d) < 0.085 && Math.max(...d) > 0.24, `${cm(Math.min(...d))} ile ${cm(Math.max(...d))} arası, ${y.toFixed(2)} m yüksekte`); } }

// ---------------------------------------------------------------- before the match
console.log('\n2. Sahaya çıkış'); { const L = SEEDS.map((q) => run((s) => new WalkOut(s), WalkOut.END, q)); common('çıkış', L); const wide = run((s) => new WalkOut(s), WalkOut.END, 3, [], 4 / 3);
  const first = [...L, wide].flatMap((l) => l.seen.filter((q) => q.shot === 0 && q.t > 0.3)), front = [6, 17, 22]; ok('ilk çekim: iki kaptan ve hakem tepeden tırnağa resimde', first.every((q) => front.every((i) => inside(q.cam!, q.J[i].top) && inside(q.cam!, q.J[i].footL) && inside(q.cam!, q.J[i].footR))), pc(first.filter((q) => front.every((i) => inside(q.cam!, q.J[i].top) && inside(q.cam!, q.J[i].footL) && inside(q.cam!, q.J[i].footR))).length / first.length));
  const heads = Math.max(...[...L, wide].flatMap((l) => l.seen.filter((q) => q.shot < 3)).flatMap((q) => q.J.map((J) => see(q.cam!, J.top)).filter(([x, y]) => Math.abs(x) < 0.45 && y < 9).map(([, y]) => y))); ok('takım adları kimsenin başına binmez (üstteki yüzde 19)', heads < 0.62, `en yüksek baş ${heads.toFixed(2)} (1 = üst kenar)`); ok('ev sahibi solda, konuk sağda', first.every((q) => see(q.cam!, q.J[6].head)[0] < see(q.cam!, q.J[17].head)[0]));
  for (const [n, o] of [[1, 0], [2, 11]]) { const S = L.flatMap((l) => l.seen.filter((q) => q.shot === n)), count = S.map((q) => q.J.filter((J, i) => i < 22 && Math.floor(i / 11) * 11 === o && inside(q.cam!, J.head, 0.95) && facing(q.cam!, J) > 0.35).length); ok(`${o ? 'konuk' : 'ev sahibi'} yüz yüze: en az üç yüz`, at(count, 0.05) >= 3, `ortanca ${at(count, 0.5)}`); }
  const last = L.flatMap((l) => l.seen.filter((q) => q.shot === 3 && q.t > 6.4)), shown = last.map((q) => q.J.filter((J, i) => i < 22 && inside(q.cam!, J.chest)).length); ok('dağılış resimde', at(shown, 0.1) >= 12, `en az ${at(shown, 0)}, ortanca ${at(shown, 0.5)} oyuncu`);
  for (const l of L) for (const q of l.seen) (q as any).b = q.ball.distanceTo(q.J[22].palmR); const B = L.flatMap((l) => l.seen.slice(30)), hold = B.map((q) => q.ball.distanceTo(q.J[22].palmR) - F.BALL), body = B.map((q) => gap(q.J[22].hips, q.J[22].chest, q.ball, q.ball) - F.BALL), leg = B.map((q) => gap(q.J[22].thighR, q.J[22].shinR, q.ball, q.ball) - F.BALL); ok('top hakemin elinde ve belinde', Math.max(...hold) < 0.05 && Math.min(...hold) > -0.03 && Math.min(...body) > 0.08 && Math.max(...body) < 0.24 && Math.min(...leg) > 0.03, `el ${cm(Math.min(...hold))}..${cm(Math.max(...hold))}, gövde ekseni ${cm(Math.min(...body))}..${cm(Math.max(...body))}, uyluk ${cm(Math.min(...leg))}`);
  { const step = (q: Seen, i: number) => q.J[i].footL.z - q.J[i].footR.z, same: number[] = []; const S = L[0].seen.filter((q) => q.t > 1 && q.t < 5.5); for (let i = 0; i < 11; i++) for (let j = i + 1; j < 11; j++) { const a = S.map((q) => step(q, i)), b = S.map((q) => step(q, j)), n = (x: number[]) => Math.sqrt(x.reduce((p, y) => p + y * y, 0)); same.push(a.reduce((p, x, k) => p + x * b[k], 0) / (n(a) * n(b))); } ok('kimse kimseyle uygun adım yürümez', at(same, 0.5) < 0.6, `adımların benzerliği ortanca ${at(same, 0.5).toFixed(2)}, ${same.filter((x) => x > 0.95).length}/${same.length} çift aynı ayakta`); }
  { const plain = new Sim({ half: 110, difficulty: 0.76, seed: 911, human: false }, [0.8, 0.8]), after = new Sim({ ...run((s) => new WalkOut(s), 1, 911).sim.cfg, human: false }, [0.8, 0.8]); const play = (s: Sim) => { s.setPhase('kickoff'); for (let i = 0; i < 60 * 40; i++) { s.step(DT, newInput()); s.events.length = 0; } return JSON.stringify([s.score, s.ball.x, s.ball.z, s.ps.map((p) => [p.x, p.z]), s.rng.s]); }; ok('ardından oynanan maç, çıkış izlenmeden oynananla aynı', play(plain) === play(after)); } }

// ---------------------------------------------------------------- after it
console.log('\n3. Tribüne selam'); { const L = [0, 1].flatMap((w) => SEEDS.map((q) => run((s) => new Salute(s, w), 12, q, [], 16 / 9, true))); L.push(run((s) => new Salute(s, 0), 8, 5, [3, 14, 15], 16 / 9, true)); common('selam', L); board('selam', L);
  L.slice(0, 6).forEach((l, n) => { const w = n < 3 ? 0 : 1, S = (k: number) => l.seen.filter((q) => q.shot === k && q.t > 0.5), men = (q: Seen, t: number) => q.J.map((J, i) => [J, i] as const).filter(([, i]) => i < 22 && +(i > 10) === t), faces = (k: number, t: number) => at(S(k).map((q) => men(q, t).filter(([J]) => inside(q.cam!, J.head, 0.95) && facing(q.cam!, J) > 0.3).length), 0.1), backs = at(S(2).map((q) => men(q, w).filter(([J]) => inside(q.cam!, J.chest) && facing(q.cam!, J) < 0).length), 0.1); if (n % 3 === 0) ok(`${w ? 'konuk' : 'ev sahibi'} kazanınca: kazananların yüzü, kaybedenlerin yüzü, tribünle birlikte`, faces(0, w) >= 4 && faces(1, 1 - w) >= 2 && backs >= 5, `${faces(0, w)}, ${faces(1, 1 - w)}, arkadan ${backs}`); }); }

console.log('\n4. Beraberlik'); { const L = SEEDS.map((q) => run((s) => new Level(s), 10, q, [], 16 / 9, true)); L.push(run((s) => new Level(s), 8, 5, [3, 4, 14], 16 / 9, true)); common('el sıkışma', L); board('el sıkışma', L); const miss: number[] = [], held: number[] = [], hang: number[] = [];
  for (const l of L) { const mates = l.scene.men.filter((m) => m.mate > m.id).map((m) => [m.id, m.mate]); for (const [a, b] of mates) {
    const d = l.seen.map((q) => q.J[a].palmR.distanceTo(q.J[b].palmR)), out = l.seen.map((q) => [a, b].some((i) => q.J[i].palmR.y > 0.95 && hyp(q.J[i].palmR.x - q.J[i].chest.x, q.J[i].palmR.z - q.J[i].chest.z) > 0.42)), hold = d.filter((x) => x < 0.09), first = d.findIndex((x) => x < 0.09), last = d.findLastIndex((x) => x < 0.09); held.push(hold.length / 60); miss.push(...hold); if (first < 0) { hang.push(9); continue; }
    let to = first, from = last; while (to > 0 && out[to - 1]) to--; while (from < d.length - 1 && out[from + 1]) from++; hang.push((first - to) / 60, (from - last) / 60);      // from the moment a hand is out until the other one is in it, and from letting go until it is down
  } }
  ok('her çiftin elleri gerçekten buluşur ve tutar', Math.min(...held) > 0.9, `en kısa ${Math.min(...held).toFixed(2)} s, avuçlar ortanca ${cm(at(miss, 0.5))} arayla, ${held.length} çift`); ok('kimsenin eli havada beklemez', Math.max(...hang) < 0.5, `en uzun ${Math.max(...hang).toFixed(2)} s`); const last = L.slice(0, 3).flatMap((l) => l.seen.filter((q) => q.shot === 1)), both = [0, 1].map((t) => at(last.map((q) => q.J.filter((J, i) => i < 22 && +(i > 10) === t && inside(q.cam!, J.head, 0.95) && facing(q.cam!, J) > 0.3).length), 0.1)); ok('sonra iki takım yan yana, yüzleri görünür', Math.min(...both) >= 4, both.join(' ve ')); }

// ---------------------------------------------------------------- the three switches
console.log('\n5. Üç seçenek'); { const box = (o: Record<string, string> = {}) => { const m = new Map(Object.entries(o)); return { m, f: (k: string, x?: string) => { if (x !== undefined) m.set(k, x); return m.get(k) ?? null; } }; }, say = (p: Presentation) => PARTS.map((k) => +p.now[k]).join('');
  const a = box(), p = new Presentation(a.f); ok('ilk ziyarette üçü de açık, hiçbir şey yazılmaz', say(p) === '111' && !a.m.size); p.set('replay', false); ok('birini kapatmak ötekilere dokunmaz ve kalıcıdır', say(p) === '101' && say(new Presentation(a.f)) === '101' && [...a.m].join() === 'sd.replay,0');
  const q = new Presentation(a.f, '?intro=0&replay=1'); ok('adres geçici olarak baskındır, yazılmaz', say(q) === '011' && say(new Presentation(a.f)) === '101'); const heard: string[] = [], off = q.onChange((k) => heard.push(k)); q.toggle('intro'); q.set('intro', true); off(); q.toggle('cinema'); ok('seçim adresi geçer, dinleyen yalnız değişeni duyar', say(q) === '110' && heard.join() === 'intro' && a.m.get('sd.intro') === '1');
  ok('?auto girişsiz başlar, istenirse girişli', say(new Presentation(box().f, '?auto')) === '011' && say(new Presentation(box().f, '?auto&intro=1')) === '111'); ok('bozuk değer varsayılandır, kapalı depo oyunu durdurmaz', say(new Presentation(box({ 'sd.cinema': 'evet' }).f, '?replay=9')) === '111' && (() => { const x = new Presentation(() => { throw new Error('kapalı'); }); x.set('cinema', false); return say(x) === '110'; })());
  /** the goal as it is told: what comes, up to the tape or to the kick-off, and when that is */
  const told = (replay: boolean, cinema: boolean, big = false) => { const s = new Show(big, false, { replay, cinema }), c: string[] = []; while (s.t < 20 && !/tape|end/.test(c.at(-1) ?? '')) { const q = s.step(DT); if (q) c.push(q); } for (let i = 0; c.at(-1) === 'end' && i < 600; i++) if (s.step(DT)) c.push('yine'); return [c.join(), s.t > 20 ? 0 : s.t] as const; }, [all] = told(true, true, true), [bare] = told(false, true, true), [plain] = told(true, false), [least] = told(false, false);
  ok('tekrar kapalı: sevinçten sonra bir kez santra; sinematik kapalı: başka yüz yok', all === 'hero,quiet,cast,react,tape' && bare === 'hero,quiet,cast,react,end' && plain === 'hero,quiet,tape' && least === 'hero,quiet,end', `${bare} · ${plain} · ${least}`); }
console.log(bad ? `\n${bad} HATA` : `\nHEPSİ GEÇTİ, ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
