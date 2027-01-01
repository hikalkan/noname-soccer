// node --experimental-transform-types tools/joyhands.ts - the hands of people who celebrate: the real skin on the real skeleton. Is a fist a fist and an open hand open, does the wrist stay straight behind it, are left and right alike, does the skin
// stay in one piece, does a hand that is asked for nothing stay the sculpted one, gloves too, and does everybody have his own way. Runs on a source without fingers.ts as well: that is where the numbers in brackets come from
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { CLIPS, sampleClip, type Clip } from '../src/player/clips.ts';
import { CH, Rig, mirrorPose, newPose, toPose, type Pose, type PoseKeys } from '../src/player/pose.ts';

const DT = 1 / 60, DEG = 180 / Math.PI, H = Math.SQRT1_2, V3 = THREE.Vector3, SIDES = ['L', 'R'], SD = [1, -1]; type V = THREE.Vector3; let bad = 0; const dice = new Rng(5); Math.random = () => dice.next();
const F: any = await import('../src/player/fingers.ts').catch(() => null), { Body, newCue } = await import('../src/player/body.ts');
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); }, mm = (x: number) => (x * 1000).toFixed(1) + ' mm', pc = (x: number) => (x * 100).toFixed(0) + '%', cl = (x: number) => Math.max(0, Math.min(1, x)), at = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * u)] ?? 0;

// ------------------------------------------------------------------ a body with its skin, drawn the way the graphics card does it
function body(tag: string, lod: string) {
  const M = JSON.parse(readFileSync(new URL(`../public/assets/${tag}.json`, import.meta.url), 'utf8')), BIN = readFileSync(new URL(`../public/assets/${tag}.bin`, import.meta.url)), buf = BIN.buffer.slice(BIN.byteOffset, BIN.byteOffset + BIN.length) as ArrayBuffer, of = (n: string) => M[lod + '.' + n];
  const P = new Float32Array(buf, of('position').o, of('position').n * 3), I = new Uint8Array(buf, of('skinIndex').o, of('skinIndex').n * 4), W = new Uint8Array(buf, of('skinWeight').o, of('skinWeight').n * 4), ix = new Uint32Array(buf, of('index').o, of('index').n), old = { I: I.slice(), W: W.slice() }, rig = new Rig(M.bones);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true)); F?.handOver(g, M.bones);
  const f = F && ((rig as any).fingers = new F.Fingers([rig.bones.by.handL, rig.bones.by.handR], M.bones)), bones: THREE.Bone[] = [...rig.list, ...(f?.list ?? [])], inv: THREE.Matrix4[] = [...Rig.inverses(M.bones), ...(f?.inverses ?? [])], B = bones.map(() => new THREE.Matrix4()), v = new V3();
  const skin = (i: number, w = { I, W }) => { const o = new V3(); for (let j = i * 4; j < i * 4 + 4; j++) if (w.W[j]) o.addScaledVector(v.fromArray(P, i * 3).applyMatrix4(B[w.I[j]]), w.W[j] / 255); return o; };
  /** the points that hang on one of these bones alone */
  const on = (...n: string[]) => { const b = n.map((x) => rig.idx[x]), L: number[] = []; for (let i = 0; i < P.length / 3; i++) for (let j = i * 4; j < i * 4 + 4; j++) if (b.includes(old.I[j]) && old.W[j] > 250) L.push(i); return L; };
  const pose = (p: Pose, ground = 1) => { rig.apply(p, ground); rig.bones.root.updateMatrixWorld(true); bones.forEach((b, i) => B[i].multiplyMatrices(b.matrixWorld, inv[i])); };
  /** seen from the hand, m from the wrist: along it, out of its palm, towards its thumb */
  const inHand = (s: number, q: V) => { const h = rig.idx['hand' + SIDES[s]]; q.sub(rig.wp[h]).applyQuaternion(rig.wq[h].clone().invert()); const x = SD[s] * q.x; return q.set(H * (x - q.y), -H * (x + q.y), q.z); };
  return { tag, rig, P, I, W, ix, old, skin, on, hands: SIDES.map((s) => on('hand' + s)), pose, inHand, count: P.length / 3 };
}
type Man = ReturnType<typeof body>; const MEN = ['player', 'keeper'].flatMap((t) => ['lod0', 'lod1'].map((l) => body(t, l))), ME = MEN[0], hand = (fi: number) => toPose((F ? { fi } : {}) as PoseKeys);

// ------------------------------------------------------------------ 1. the shapes
/** both hands in a pose, every point of them seen from its own wrist */
const shape = (m: Man, p: Pose) => { m.pose(p, 0); return m.hands.map((L, s) => new Map(L.map((i) => [i, m.inHand(s, m.skin(i))]))); };
console.log('\n1. ELİN ŞEKLİ: oyuncu ve kaleci eldiveni, yakın ve uzak model  (parantezde bu işten önce)');
{
  let moved = 0; for (const m of MEN) for (const n of ['throw', 'throw_wait', 'gk_hold', 'gk_curse', 'gk_catch', 'g_clap', 'p_crest', 'handshead']) { const c = CLIPS[n]; if (!c) continue; for (const u of [0.2, 0.7]) { m.pose(sampleClip(c, u * c.dur, newPose())); for (let i = 0; i < m.count; i++) moved = Math.max(moved, m.skin(i).distanceTo(m.skin(i, m.old))); } } ok('istenmeyince el yontulduğu gibi: eldiven, taç, kaleci pozları', moved < 1e-4, mm(moved));
  const REST = MEN.map((m) => shape(m, hand(0))), FISTS = MEN.map((m) => shape(m, hand(100))), OPENS = MEN.map((m) => shape(m, hand(-30))), long = (S: Map<number, V>[][]) => Math.max(...S.flat().flatMap((h) => [...h.values()].map((q) => q.x)));
  ok('yumruk kapalı: bilekten en uca', long(FISTS) < 0.122, `${mm(long(FISTS))}, gevşek el ${mm(long(REST))}, açık el ${mm(long(OPENS))}  (hepsi 171.3)`);
  /** the ends of the fingers: what lies furthest from the wrist in the sculpted hand; and the palm: skin no finger moves */
  const ends = (k: number, s: number) => { const L = [...REST[k][s]].filter(([, q]) => q.z < 0.045), far = Math.max(...L.map(([, q]) => q.x)); return L.filter(([, q]) => q.x > far - 0.022).map(([i]) => i); }, palm = (k: number, s: number) => [...REST[k][s]].filter(([i, q]) => q.y > 0.004 && q.x > 0.02 && q.x < 0.088 && q.z < 0.03 && FISTS[k][s].get(i)!.distanceTo(q) < 1e-3).map(([, q]) => q);
  const deep: Record<string, number> = { player: 9, keeper: 9 }; let high = 0, flat = 0, bent = 0, sides = 0; MEN.forEach((m, k) => { for (const s of [0, 1]) {
    const T = ends(k, s), Q = palm(k, s); for (const i of T) { const q = FISTS[k][s].get(i)!, near = Q.map((o) => [Math.hypot(o.x - q.x, o.z - q.z), o.y]).sort((a, b) => a[0] - b[0]).slice(0, 3); deep[m.tag] = Math.min(deep[m.tag], q.y - near.reduce((n, o) => n + o[1], 0) / 3); }
    high = Math.max(high, at(T.map((i) => FISTS[k][s].get(i)!.y), 0.5)); const [o, r] = [OPENS, REST].map((S) => { const q = T.reduce((n, i) => n.add(S[k][s].get(i)!), new V3()).divideScalar(T.length); return Math.abs(Math.atan2(q.y - 0.002, q.x - 0.084)) * DEG; }); flat = Math.max(flat, o); bent = Math.max(bent, r); } });
  ok('parmak uçları avuçta: ne içinde, ne havada', deep.player > -0.01 && deep.keeper > -0.022 && high < 0.04, `en derin ${mm(deep.player)}, dolgulu eldivende ${mm(deep.keeper)}, yükseklik ${mm(high)}`); ok('açık el düz: parmakların avuçla açısı', flat < 12, `${flat.toFixed(1)}°, gevşek el ${bent.toFixed(1)}°`);
  // the two sculpted hands are not the same down to the last triangle, their small bones have to be
  for (const m of MEN) for (const fi of [-30, 40, 100]) { m.pose(hand(fi), 0); const L = (m.rig as any).fingers?.list as THREE.Bone[] | undefined; if (!L) continue; const n = L.length / 2; for (let i = 0; i < n; i++) { const a = new V3(0.01, -0.01, 0).applyMatrix4(L[i].matrixWorld), b = new V3(-0.01, -0.01, 0).applyMatrix4(L[i + n].matrixWorld); sides = Math.max(sides, Math.hypot(a.x + b.x, a.y - b.y, a.z - b.z)); } } ok('sol ve sağ el birbirinin aynası', sides < 1e-4, mm(sides));
  let torn = 0, off = 0; MEN.forEach((m, k) => { for (const S of [FISTS, OPENS]) for (const s of [0, 1]) for (let t = 0; t < m.ix.length; t += 3) for (let e = 0; e < 3; e++) { const a = m.ix[t + e], b = m.ix[t + ((e + 1) % 3)], p = REST[k][s].get(a), q = REST[k][s].get(b); if (p && q) torn = Math.max(torn, S[k][s].get(a)!.distanceTo(S[k][s].get(b)!) - p.distanceTo(q)); } for (let i = 0; i < m.count; i++) off = Math.max(off, Math.abs(m.W[i * 4] + m.W[i * 4 + 1] + m.W[i * 4 + 2] + m.W[i * 4 + 3] - 255)); }); ok('deri tek parça: en çok uzayan kenar, ağırlıkların toplamı', torn < 0.026 && off === 0, `${mm(torn)}, sapma ${off}`);
}

// ------------------------------------------------------------------ 2. the clips as they are drawn
const JOYS = ['fistpump', 'roar', 'kneeslide', 'belly', 'badge', 'hug', 'ears', 'wings', 'clapup', 'backflip', 'p_fist'], /** he waves somebody closer, he holds a hand behind his ear: neither fist nor flat on purpose */ CUPS = /^(hug|ears)/, WAS: Record<string, string> = { fistpump: '60° 100%', roar: '60° 100%', kneeslide: '20° 100%', belly: '20° 100%', badge: '20° 100%', hug: '58° 100%', p_fist: '16° 100%' };
/** how near two limbs come to each other */
const gap = (p: V, q: V, a: V, b: V) => { const d1 = q.clone().sub(p), d2 = b.clone().sub(a), d3 = p.clone().sub(a), A = d1.dot(d1) || 1e-9, E = d2.dot(d2) || 1e-9, B = d1.dot(d2), c = d1.dot(d3), f = d2.dot(d3), n = A * E - B * B; let s = n > 1e-9 ? cl((B * f - c * E) / n) : 0, t = (B * s + f) / E; if (t < 0 || t > 1) { t = cl(t); s = cl((B * t - c) / A); } return d3.addScaledVector(d1, s).addScaledVector(d2, -t).length(); };
interface Hand { /** degrees out of the line of the forearm */ wrist: number; elbow: number; /** see FIST and FLAT, 0 without fingers */ curl: number; /** above his shoulders */ up: boolean; /** air to his own head and trunk, as in cheer.ts */ air: number; /** seen from his hips */ p: V }
function look(R: Rig, s: number): Hand {
  const n = SIDES[s], j = (b: string, x = 0, y = 0, z = 0) => new V3(x, y, z).applyQuaternion(R.wq[R.idx[b]]).add(R.wp[R.idx[b]]), h = j('hand' + n), e = j('fore' + n), tip = j('hand' + n, SD[s] * 0.11, -0.11);
  return { wrist: 2 * Math.acos(Math.min(1, Math.abs(R.bones.by['hand' + n].quaternion.w))) * DEG, elbow: e.clone().sub(j('arm' + n)).angleTo(h.clone().sub(e)) * DEG, curl: (R as any).curl?.[s] ?? 0, up: h.y > j('neck').y, air: Math.min(gap(h, tip, j('neck'), j('head', 0, 0.17, 0.02)) - 0.095, gap(h, tip, j('hips'), j('chest')) - 0.12), p: h.sub(j('hips')) };
}
const film = (c: Clip) => Array.from({ length: Math.round(c.dur / DT) + 1 }, (_, i) => { ME.rig.apply(sampleClip(c, Math.min(i * DT, c.dur - 1e-6), newPose())); return [look(ME.rig, 0), look(ME.rig, 1)]; }), half = (h: Hand) => h.curl > -12 && h.curl < 45, most = (L: Hand[], f: (h: Hand) => number) => Math.max(0, ...L.map(f)), least = (L: Hand[]) => Math.min(...L.map((h) => h.air));
console.log('\n2. ÇİZİLEN HAREKETLER\n  klip       bilek  yumrukta  yarı açık el  dirsek  kendine boşluk   (önce: bilek, yarı açık el)');
{
  const all: Hand[] = [], limp: string[] = []; let open = 0, twist = 0, fist = 0; for (const n of JOYS) {
    const c = CLIPS[n], S = film(c).flat(), up = S.filter((h) => h.up), w = up.length ? up.filter(half).length / up.length : 0, k = most(S.filter((h) => h.curl > 60), (h) => h.wrist); all.push(...S); fist = Math.max(fist, k); if (w > 0.25 && !CUPS.test(n)) limp.push(n);
    console.log(`  ${n.padEnd(10)} ${most(S, (h) => h.wrist).toFixed(0).padStart(4)}° ${k.toFixed(0).padStart(8)}° ${pc(w).padStart(13)} ${most(S, (h) => h.elbow).toFixed(0).padStart(6)}° ${mm(least(S)).padStart(15)}   ${WAS[n] ? `(${WAS[n]})` : ''}`);
    if (c.loop) open = Math.max(open, ...c.k[0].map((x, i) => Math.abs(x - c.k[c.k.length - 1][i]))); const a = newPose(), b = newPose(), m = newPose(); for (let t = 0; t <= c.dur; t += 0.05) { mirrorPose(sampleClip(c, t, a), m); sampleClip(CLIPS[n + '_M'], t, b); for (let i = 0; i < m.length; i++) twist = Math.max(twist, Math.abs(m[i] - b[i])); }
  }
  ok('bilek kırılmaz', most(all, (h) => h.wrist) < 25, `${most(all, (h) => h.wrist).toFixed(0)}°  (60°)`); ok('yumruğun arkasında bilek düz durur', !!F && fist < 18, fist.toFixed(0) + '°'); ok('havadaki el ya yumruktur ya açık', !limp.length, limp.join(', ') || 'çağıran ve kulağa giden el dışında hepsi'); ok('dirsek kırılmaz, el kendi başına ve gövdesine girmez', most(all, (h) => h.elbow) < 145 && least(all) > 0, `${most(all, (h) => h.elbow).toFixed(0)}°, ${mm(least(all))}`); ok('dönen hareket başladığı yerde biter', open < 0.5, `${open.toFixed(1)}°  (yumruk sallayan sol kol 84° sıçrıyordu)`); ok('sola çizilen sağa çizilenin aynası', twist < 0.01, twist.toFixed(3) + '°');
  /** m between the skin of the left hand and the palm of the right one, less than nothing = through it */
  let clap = 9; const c = CLIPS.clapup; for (let t = 0; t < c.dur; t += DT) { ME.pose(sampleClip(c, t, newPose())); const [l, r] = ME.hands.map((L) => L.map((i) => ME.inHand(1, ME.skin(i)))); const over = l.filter((q) => q.x > 0.02 && q.z < 0.04 && q.z > -0.03).map((q) => q.y); if (over.length > 20) clap = Math.min(clap, at(over, 0.05) - Math.max(...r.filter((q) => q.x < 0.09 && q.z < 0.03).map((q) => q.y))); } ok('başının üstünde alkış: avuç avuca değer, içinden geçmez', Math.abs(clap) < 0.008, `${mm(clap)}  (-45.0 mm)`);
  let near = 9; const trunk = ME.on('chest', 'spine'); for (const t of [0.34, 0.64, 0.94]) { ME.pose(sampleClip(CLIPS.badge, t, newPose())); const T = trunk.map((i) => ME.skin(i)); for (const i of ME.hands[1]) { const q = ME.skin(i); for (const o of T) near = Math.min(near, o.distanceTo(q)); } } ok('armaya vuran yumruk formaya değer', near < 0.01, mm(near));
}

// ------------------------------------------------------------------ 3. eight people do the same, each with a body of his own, as in a match: his arms, the springs, the ground
const BONES = JSON.parse(readFileSync(new URL('../public/assets/player.json', import.meta.url), 'utf8')).bones;
function man(name: string) {
  const rig = new Rig(BONES), b = new Body({ rig, root: { scale: { x: 1.1, y: 1.1, z: 1.1 } }, nod: 0, tilt: 0 } as never), C = newCue(), c = CLIPS[name], out: Hand[][] = []; C.look.set(0, 1.6, 8);
  for (let i = -30; i * DT < (c.loop ? 2 : 1) * c.dur - 1e-6; i++) { if (i >= 0) { C.clip = name; C.t = i * DT; } b.update(DT, C, i * DT); if (i >= 0) out.push([look(rig, 0), look(rig, 1)]); } return out;
}
console.log('\n3. TAKIM ARKADAŞLARI: aynı hareketi yapan sekiz kişi, oyundaki gövdeyle');
{
  const all: Hand[] = [], own: [string, number][] = []; let v = 0; for (const n of JOYS.filter((x) => CLIPS[x].up === 0)) {
    const P = Array.from({ length: 8 }, () => man(n)), d: number[] = []; for (let i = 0; i < P[0].length; i++) for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) for (const s of [0, 1]) d.push(P[a][i][s].p.distanceTo(P[b][i][s].p)); own.push([n, at(d, 0.9)]);
    for (const L of P) { all.push(...L.flat()); if (n !== 'backflip') for (let i = 1; i < L.length; i++) for (const s of [0, 1]) v = Math.max(v, (L[i][s].p.distanceTo(L[i - 1][s].p) * 1.1) / DT); }
  }
  const free = own.filter(([n]) => n !== 'clapup').map((x) => x[1]); ok('kimse ötekinin kopyası değil, ama aynı hareket: eller arası', Math.min(...free) > 0.02 && Math.max(...free) < 0.2, own.map(([n, x]) => `${n} ${(x * 100).toFixed(0)}`).join(', ') + ' cm'); ok('bilek, dirsek, kendine boşluk oyunda da yerinde', most(all, (h) => h.wrist) < 25 && most(all, (h) => h.elbow) < 145 && least(all) > 0, `${most(all, (h) => h.wrist).toFixed(0)}°, ${most(all, (h) => h.elbow).toFixed(0)}°, ${mm(least(all))}`); ok('el sıçramaz, m/s', v < 17, `${v.toFixed(1)}  (17.2, turun başa döndüğü karede)`);
}
console.log('\nEN İYİ GÖRÜLEN ANLAR, s: fistpump 0.36, roar 0.24 1.18 2.30, kneeslide 0.90 1.55, belly 2.70, badge 0.34 1.80, hug 0.30 1.24, clapup 0.27, wings 0.35, backflip 1.40, p_fist 0.62');
console.log(bad ? `\n${bad} HATA` : '\nhepsi tamam'); process.exitCode = bad ? 1 : 0;
