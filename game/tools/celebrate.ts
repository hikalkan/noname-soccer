// node --experimental-transform-types tools/celebrate.ts [maç sayısı] - sevinçte golcünün yolu açık mı, kimse kimsenin içinden geçiyor mu
// Botların maçlarındaki her gol, sırayla her duyguyla, pasörlü ve pasörsüz, normal ve son dakika olarak kutlanır. Kamera ve gösteri sırası yok: onlar cheer.ts ve partycam.ts işi.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { GREAT, openers, Party, weight, type Feeling, type Goal } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Input, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

type V = THREE.Vector3; const V3 = THREE.Vector3, DT = 1 / 60, G = globalThis as any, hyp = Math.hypot, cl = (x: number) => Math.max(0, Math.min(1, x));
const MATCHES = Number(process.argv[2]) || 42, LONG = 5 /* saniye */, FROM = 0.8 /* s: bundan önce maçın kendi temasları ayrılıyor */, MOODS: Feeling[] = ['lead', 'level', 'hurry', 'turned', 'more', 'solace', 'gift'];
let dice = new Rng(1); Math.random = () => dice.next();

// oyuncular çizilmez, ama iskeletleri gerçek
const bones = (f: string) => JSON.parse(readFileSync(new URL('../public/assets/' + f, import.meta.url), 'utf8')).bones, BONES: any = { player: bones('player.json'), keeper: bones('keeper.json') };
G.__view = (look: any) => {
  const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk);
  return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } };
};
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
registerHooks({
  resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)),
  load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)),
});
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} };
const CAM = new THREE.PerspectiveCamera(), BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'), idle = newInput();

// gövde ve kollar kapsül: iki eklem, yarıçap (cheer.ts ile aynı ölçüler)
const LIMBS: [string, string, number][] = [['hips', 'chest', 0.13], ['chest', 'neck', 0.1], ['armL', 'armR', 0.07], ['neck', 'top', 0.085]];
for (const s of ['L', 'R']) for (const [a, b, r] of [['arm', 'fore', 0.045], ['fore', 'hand', 0.036], ['hand', 'tip', 0.03], ['thigh', 'shin', 0.07], ['shin', 'foot', 0.05]] as [string, string, number][]) LIMBS.push([a + s, b + s, r]);
const JOINTS = [...new Set(LIMBS.flatMap(([a, b]) => [a, b]))].filter((n) => !/^(top|tip)/.test(n));
function joints(A: any, p: Pl) {
  const a = A.a[p.id], I = a.view.rig.idx, J: Record<string, V> = {}; for (const n of JOINTS) J[n] = A.joint(a, I[n], new V3());
  J.top = A.joint(a, I.head, new V3(), 0, 0.17, 0.02); J.tipL = A.joint(a, I.handL, new V3(), 0.11, -0.11); J.tipR = A.joint(a, I.handR, new V3(), -0.11, -0.11); return J;
}
const u = new V3(), v = new V3(), w = new V3();
/** iki doğru parçasının arası, metre */
function gap(p: V, q: V, a: V, b: V) {
  u.subVectors(q, p); v.subVectors(b, a); w.subVectors(p, a); const A = u.dot(u) || 1e-9, E = v.dot(v) || 1e-9, B = u.dot(v), c = u.dot(w), f = v.dot(w), n = A * E - B * B;
  let s = n > 1e-9 ? cl((B * f - c * E) / n) : 0, t = (B * s + f) / E; if (t < 0 || t > 1) { t = cl(t); s = cl((B * t - c) / A); } return w.addScaledVector(u, s).addScaledVector(v, -t).length();
}
/** iki adamın arası, metre: eksi = iç içe */
const clash = (a: Record<string, V>, b: Record<string, V>) => { let m = 9; for (const [p, q, r] of LIMBS) for (const [x, y, z] of LIMBS) m = Math.min(m, gap(a[p], a[q], b[x], b[y]) - r - z); return m; };

interface Shot { name: string; back: boolean; /** golcü temasla hız kaybetti: arkadaşına, rakibe, m/s */ mate: number; foe: number; /** kare başına en derin temas, m */ deep: number[]; /** konumun hızdan en büyük sapması, m */ leap: number; /** koşarken bir o yana bir bu yana dönen */ zigzag: number; /** yanına ilk gelen, s */ first: number; /** ortaya koşunun yolu / kuş uçuşu */ bend: number }
const shots: Shot[] = [];

function film(S: Sim, A: any, e: Goal, big: boolean) {
  const k = shots.length, mood = MOODS[k % MOODS.length], near = (to: { x: number; z: number }) => S.mates(e.team).filter((p) => p.idx && !p.off).sort((a, b) => hyp(a.x - to.x, a.z - to.z) - hyp(b.x - to.x, b.z - to.z)), h = e.own ? near(S.ball)[0] : e.by;
  const clip = S.rng.pick(openers(mood, big, h.idx >= 9)), pal = k % 5 ? near(h).filter((p) => p !== h)[k % 4] : null, party = new Party(S, h, e.team, Math.sign(S.ball.x), clip, S.rng.chance(0.6) ? 'wings' : '', { pal, mood, unlucky: null });
  const shot: Shot = { name: `${k + 1}: ${clip}, ${mood}${pal ? ', pasörlü' : ''}${S.lastMinute ? ', son dakika' : ''}`, back: party.back, mate: 0, foe: 0, deep: [], leap: 0, zigzag: 0, first: 9, bend: 1 }, ways = new Map<number, { face: number; to: number; at: number; n: number }>();
  A.party = party; let way = 0, x0 = 0, z0 = 0, on = false;
  for (let t = 0; t < LONG; t += DT) {
    const was = S.ps.map((p) => ({ x: p.x, z: p.z })), v0 = hyp(h.vx, h.vz); A.prev(); party.step(DT); S.step(DT, idle); S.events.length = 0; A.update(DT, 1, CAM, t, 900);
    const others = S.ps.filter((p) => p !== h && !p.off), lost = v0 - hyp(h.vx, h.vz), hit = others.filter((p) => hyp(p.x - h.x, p.z - h.z) < 0.99);
    // frene basan saniyede 14 m/s kaybeder, adım başına 0.23: bundan fazlasını biri almıştır
    if (t > 0.1 && h.state === 'emote' && lost > 0.4 && hit.length) { if (hit.some((p) => p.team === h.team)) shot.mate = Math.max(shot.mate, lost); else shot.foe = Math.max(shot.foe, lost); }
    if (party.back && !on && (-h.vx * h.x) / (Math.abs(h.x) || 1) > 2 && Math.abs(h.vz) < Math.abs(h.vx)) { on = true; x0 = h.x; z0 = h.z; } else if (on) { way += hyp(h.x - was[h.id].x, h.z - was[h.id].z); if (way > 3) shot.bend = Math.max(shot.bend, way / (hyp(h.x - x0, h.z - z0) || 0.01)); }
    const men = S.ps.filter((p) => !p.off && p.team === e.team && (p === h || hyp(p.x - h.x, p.z - h.z) < 6)); if (men.some((p) => p !== h && hyp(p.x - h.x, p.z - h.z) < 2.6)) shot.first = Math.min(shot.first, t);
    for (const p of men) {
      if (p.state !== 'emote') continue; const speed = hyp(p.vx, p.vz); shot.leap = Math.max(shot.leap, Math.abs(hyp(p.x - was[p.id].x, p.z - was[p.id].z) - speed * DT));
      // görünen yön gövdenin yönü: koşarken bir yana, öbür yana, yine ilk yana, her biri çeyrek saniye içinde
      const W = ways.get(p.id) ?? { face: p.face, to: 0, at: t, n: 0 }, d = Math.atan2(Math.sin(p.face - W.face), Math.cos(p.face - W.face)) / DT, to = speed > 2 && hyp(p.wx, p.wz) > 0.1 && Math.abs(d) > 2.5 ? Math.sign(d) : 0; ways.set(p.id, W); W.face = p.face;
      if (t - W.at > 0.25) W.n = W.to = 0; if (!to) continue; if (W.to === -to && ++W.n === 2 && t > FROM) shot.zigzag++; W.to = to; W.at = t;
    }
    if (t < FROM || Math.round(t / DT) % 2) continue; const J = men.map((p) => joints(A, p)); let deep = 9;
    // eli golcünün omzunda duran pasör bilerek değer
    men.forEach((p, i) => men.forEach((q, j) => { if (i < j && hyp(p.x - q.x, p.z - q.z) < 2 && !(pal && (p === pal || q === pal) && (p === h || q === h) && party.wits(pal.id)?.up)) deep = Math.min(deep, clash(J[i], J[j])); })); shot.deep.push(deep);
  }
  A.party = null; shots.push(shot);
}

for (let g = 0; g < MATCHES; g++) {
  dice = new Rng(4100 + g); const foe = 1 + (g % 4), S = new Sim({ half: 80, difficulty: 0.76, seed: 910 + g * 7, human: true, style: STYLES[foe] }, [0.86, [0, 0.8, 0.76, 0.78, 0.76][foe]]), A = new Actors(S, TEAM, TEAM), I = newInput();
  const game = (G.__game = { S, ctl: {} as { bot?: (I: Input) => void } }); (0, eval)(BOT); S.setPhase('kickoff'); let on = false;
  for (let t = 0; t < 60 * 400 && S.phase !== 'full' && !S.so; t++) {
    if (S.ball.shot && !on) A.sync(true); on = !!S.ball.shot; A.prev(); game.ctl.bot!(I); S.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; if (on) A.update(DT, 1, CAM, t * DT, 900);
    const e = S.events.find((e) => e.e === 'goal'); S.events.length = 0;
    if (e?.e === 'goal') {
      const r = S.rng.s, was: [boolean, number, number] = [S.lastMinute, S.score[0], S.score[1]], big = weight(e, S, 0) >= GREAT; if (shots.length % 3 === 0) { S.lastMinute = true; S.score[0] = S.score[1] = 2; }
      dice = new Rng(r); film(S, A, e, big); dice = new Rng(r ^ 77); S.rng.s = r; [S.lastMinute, S.score[0], S.score[1]] = was; S.afterGoal((1 - e.team) as 0 | 1); on = false;
    }
    if (S.phase === 'half') { if (S.next === 'shootout') break; S.nextHalf(); on = false; }
  }
}

let bad = 0; const ok = (name: string, good: boolean, note: string) => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); };
const pc = (x: number) => (x * 100).toFixed(1) + '%', part = <T>(L: T[], f: (x: T) => boolean) => L.filter(f).length / (L.length || 1), list = (L: Shot[], f: (s: Shot) => string) => L.slice(0, 5).map((s) => `\n         ${s.name}: ${f(s)}`).join('');
const back = shots.filter((s) => s.back), stay = shots.filter((s) => !s.back), deep = shots.flatMap((s) => s.deep), mid = (L: number[], k: number) => [...L].sort((a, b) => a - b)[Math.floor(k * (L.length - 1))] ?? 0;
console.log(`\n${shots.length} gol, ${MATCHES} maç: ${stay.length} köşeye, ${back.length} ortaya koşu`);
ok('arkadaşı golcünün yolunu kesmez', part(shots, (s) => s.mate > 0) < 0.02, pc(part(shots, (s) => s.mate > 0)) + ' gol' + list(shots.filter((s) => s.mate > 0), (s) => `-${s.mate.toFixed(1)} m/s`));
ok('rakibe de nadiren çarpar', part(shots, (s) => s.foe > 0) < 0.05, pc(part(shots, (s) => s.foe > 0)) + ' gol' + list(shots.filter((s) => s.foe > 0), (s) => `-${s.foe.toFixed(1)} m/s`));
ok('acele eden ortaya düz koşar, arkadaşları yolunu açar', back.every((s) => !s.mate) &&mid(back.map((s) => s.bend), 1) < 1.1, `yolu kuş uçuşunun ${mid(back.map((s) => s.bend), 0.5).toFixed(2)} / ${mid(back.map((s) => s.bend), 1).toFixed(2)} katı` + list(back.filter((s) => s.mate || s.bend >= 1.1), (s) => `${s.bend.toFixed(2)} katı`));
ok('iki kişi iç içe geçmez, en çok kolu sürtünür', part(deep, (x) => x < -0.03) < 0.015 && Math.min(...deep) > -0.1, `${pc(part(deep, (x) => x < -0.03))} kare, en derin ${(Math.min(...deep) * 100).toFixed(0)} cm` + list(shots.filter((s) => Math.min(...s.deep) < -0.075), (s) => `${(Math.min(...s.deep) * 100).toFixed(0)} cm`));
ok('kimse ışınlanmaz: konum hızdan gelir', shots.every((s) => s.leap < 0.12), `en çok ${(Math.max(...shots.map((s) => s.leap)) * 100).toFixed(1)} cm fark`);
ok('koşarken bir o yana bir bu yana dönmez', part(shots, (s) => s.zigzag > 0) < 0.1, pc(part(shots, (s) => s.zigzag > 0)) + ' gol' + list(shots.filter((s) => s.zigzag), (s) => `${s.zigzag} kez`));
ok('sevinç gecikmez: ilk arkadaşı çabuk gelir', mid(stay.map((s) => s.first), 0.5) < 1.4, `${mid(stay.map((s) => s.first), 0.5).toFixed(2)} / ${mid(stay.map((s) => s.first), 0.9).toFixed(2)} s`);
console.log(bad ? `\n${bad} HATA` : '\nhepsi tamam'); process.exit(bad ? 1 : 0);
