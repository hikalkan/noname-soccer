// node --experimental-transform-types tools/raisedarm.ts - an arm that goes up takes its shirt along: no flat shoulder, no corner beside the neck, no cut under the sleeve, no stripes drawn out on the flank. And the referee's card: held by thumb and fingers, upright, clear of his head, his eyes on the man, and out of his pocket and back into it whatever the match does meanwhile
// The real skin on the real skeleton. "önce" = the same pose with the weights as they are in the .bin files, without src/player/armpit.ts. Run it after a change of the shirt or the arms in art/, of armpit.ts, card.ts or of a clip with a raised arm
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), W = globalThis as any, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, H = Math.SQRT1_2, SD = [1, -1], SIDES = ['L', 'R'], dice = new Rng(5); Math.random = () => dice.next(); type V = THREE.Vector3;
registerHooks({ load(url, ctx, next) {
  if (url.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' }; if (/\/src\/.*\.json$/.test(url)) return { format: 'module', shortCircuit: true, source: 'export default ' + readFileSync(fileURLToPath(url), 'utf8') };
  if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx); return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
} });
const pen: any = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 1 }) : /Gradient$|Pattern$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
W.window = W; W.document = { createElement: () => ({ width: 1, height: 1, getContext: () => pen }) }; THREE.TextureLoader.prototype.loadAsync = (async () => new THREE.Texture()) as any;
W.fetch = async (u: string) => { const b = readFileSync(ROOT + 'public' + u); return { json: async () => JSON.parse(b.toString()), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
const { loadPlayers, PlayerView } = await import('../src/player/view.ts'), { TEAMS } = await import('../src/player/kit.ts'), { Body, newCue } = await import('../src/player/body.ts'), { CLIPS, locomotion, sampleClip } = await import('../src/player/clips.ts'), { CH, newPose, toPose } = await import('../src/player/pose.ts'), { CARD, drawn, hold } = await import('../src/player/card.ts'); await loadPlayers();

let bad = 0; const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); }, mm = (x: number) => (x * 1000).toFixed(1) + ' mm', cm = (x: number) => (x * 100).toFixed(1) + ' cm', pc = (x: number) => '%' + (x * 100).toFixed(0), at = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * u)] ?? 0;

// ------------------------------------------------------------------ a man with both skins: 0 = as it comes out of the .bin, 1 = as the game has it
function man(keeper: boolean, lod: 0 | 1) {
  const tag = keeper ? 'keeper' : 'player', v = new PlayerView(keeper ? TEAMS[0].gk : TEAMS[0].kit, { skin: 1, hair: null, hairColor: '#222222', beard: 0, fade: 0.9, boots: '#222222', height: 1, bulk: 1, num: 9, name: '', keeper }); v.setLod(lod);
  const meta = JSON.parse(readFileSync(`${ROOT}public/assets/${tag}.json`, 'utf8')), file = readFileSync(`${ROOT}public/assets/${tag}.bin`), buf = file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer, raw = (n: string) => { const q = meta[`lod${lod}.${n}`]; return new Uint8Array(buf, q.o, q.n * 4); };
  const g = v.mesh.geometry, P = g.attributes.position.array, region = g.attributes.region, count = g.attributes.position.count, ix = g.index!.array, rig = v.rig, B = v.mesh.skeleton.bones, inv = v.mesh.skeleton.boneInverses, first = rig.list.length + 10 /* after the fingers */, each = (B.length - first) / 2;
  const skins = [{ I: raw('skinIndex'), W: raw('skinWeight') }, { I: g.attributes.skinIndex.array, W: g.attributes.skinWeight.array }], M = B.map(() => new THREE.Matrix4()), seen = new THREE.Matrix4(), t = new V3(), chestJ = new V3(...rig.defs[rig.idx.chest].j);
  const matrices = () => { const r = rig.bones.root; r.parent?.matrixWorld.identity(); r.updateMatrixWorld(true); B.forEach((b, i) => M[i].multiplyMatrices(b.matrixWorld, inv[i])); /* seen from his chest, as if it had never moved */ seen.makeTranslation(chestJ).multiply(t2.copy(rig.bones.by.chest.matrixWorld).invert()); }, t2 = new THREE.Matrix4();
  const point = (i: number, k: number, o = new V3()) => { const { I, W } = skins[k]; o.set(0, 0, 0); for (let j = i * 4; j < i * 4 + 4; j++) if (W[j]) o.addScaledVector(t.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(M[I[j]]), W[j] / 255); return o; };
  /** share of these bones of the skeleton in a corner, 0..1, as it comes out of the .bin */
  const has = (i: number, ...n: string[]) => { let w = 0; for (let j = i * 4; j < i * 4 + 4; j++) if (n.includes(rig.list[skins[0].I[j]].name)) w += skins[0].W[j] / 255; return w; }, pick = (f: (i: number) => boolean) => Array.from({ length: count }, (_, i) => i).filter(f);
  const shirt = pick((i) => region.getX(i) === 1), /** the loop of cloth half-way between trunk and arm */ loop = SIDES.map((n) => shirt.filter((i) => { const a = has(i, 'arm' + n); return a > 0.35 && a < 0.65; }));
  /** how high an arm points, seen from his chest: 0 = level, 1 = straight up */
  const high = (s: number) => t.set(SD[s] * H, -H, 0).applyQuaternion(rig.bones.by['arm' + SIDES[s]].quaternion).applyQuaternion(rig.bones.by['clav' + SIDES[s]].quaternion).y;
  return { v, lod, rig, P, count, ix, region, B, first, each, skins, shirt, loop, matrices, seen, point, has, pick, high, pose: (p: Float32Array) => { rig.apply(p); matrices(); } };
}
type Man = ReturnType<typeof man>; const PLAYER = man(false, 0), KEEPER = man(true, 0), MEN = [PLAYER, man(false, 1), KEEPER, man(true, 1)], who = (m: Man) => `${m.v.look.keeper ? 'kaleci' : 'oyuncu'} ${m.lod ? 'uzak' : 'yakın'}`;

/** as wide as a cloud of points is where it is widest, m (mean distance from its middle that way) */
function wide(L: V[]) {
  const c = L.reduce((n, p) => n.add(p), new V3()).divideScalar(L.length), S = [0, 0, 0, 0, 0, 0]; for (const p of L) { const x = p.x - c.x, y = p.y - c.y, z = p.z - c.z; S[0] += x * x; S[1] += x * y; S[2] += x * z; S[3] += y * y; S[4] += y * z; S[5] += z * z; }
  const q = new V3(0.5, 0.6, 0.7); for (let i = 0; i < 40; i++) q.set(S[0] * q.x + S[1] * q.y + S[2] * q.z, S[1] * q.x + S[3] * q.y + S[4] * q.z, S[2] * q.x + S[4] * q.y + S[5] * q.z).normalize();
  return Math.sqrt((S[0] * q.x * q.x + S[3] * q.y * q.y + S[5] * q.z * q.z + 2 * (S[1] * q.x * q.y + S[2] * q.x * q.z + S[4] * q.y * q.z)) / L.length);
}
const REST = new Map(MEN.map((m) => [m, m.loop.map((L) => wide(L.map((i) => new V3().fromArray(m.P as Float32Array, i * 3))))])), thick = (m: Man, s: number, k: number) => wide(m.loop[s].map((i) => m.point(i, k))) / REST.get(m)![s];
/** For the eye only, in the pose he is in: how many corners of that loop lie above, below, in front of and behind the arm in the sculpt, and how much of their distance is left across it. It tells which side of a shoulder gives way, and how few corners a far shirt has there */
const ring = (m: Man, s: number) => {
  const J = m.rig.defs[m.rig.idx['arm' + SIDES[s]]].j, Q: number[][] = [[], [], [], []], rest = (i: number) => new V3().fromArray(m.P as Float32Array, i * 3); for (const i of m.loop[s]) { const p = rest(i), v = (SD[s] * (p.x - J[0]) + p.y - J[1]) * H, z = p.z - J[2]; Q[Math.abs(v) > Math.abs(z) ? (v > 0 ? 0 : 1) : z > 0 ? 2 : 3].push(i); }
  const mid = (L: number[], f: (i: number) => V) => L.reduce((c, i) => c.add(f(i)), new V3()).divideScalar(L.length), left = (a: number[], b: number[]) => (a.length && b.length ? pc(mid(a, (i) => m.point(i, 1)).distanceTo(mid(b, (i) => m.point(i, 1))) / mid(a, rest).distanceTo(mid(b, rest))) : 'yok');
  return `üst/alt/ön/arka ${Q.map((q) => q.length).join('/')} köşe, üst-alt ${left(Q[0], Q[1])}, ön-arka ${left(Q[2], Q[3])}, üst-ön ${left(Q[0], Q[2])}, üst-arka ${left(Q[0], Q[3])}`;
};
/** The line under his arm, seen from in front: how far his shirt reaches out at each of these heights, half-way between his front and his back, m. HEIGHTS: from his waist to his shoulder. A cut or a notch is where it falls behind the straight way from the one to the other */
const HEIGHTS = Array.from({ length: 21 }, (_, i) => 1.1 + i * 0.02), notch = (m: Man, s: number, k: number) => {
  const Q = new Map(m.shirt.map((i) => [i, m.point(i, k).applyMatrix4(m.seen)])), out = HEIGHTS.map(() => 0); let long = 0;
  for (let t = 0; t < m.ix.length; t += 3) { const T = [Q.get(m.ix[t]), Q.get(m.ix[t + 1]), Q.get(m.ix[t + 2])]; if (!T.every((p) => p)) continue; for (let e = 0; e < 3; e++) {
    const a = T[e]!, b = T[(e + 1) % 3]!; if (SD[s] * a.x > 0.1) long = Math.max(long, a.distanceTo(b)); HEIGHTS.forEach((h, n) => { if ((a.y - h) * (b.y - h) >= 0) return; const u = (h - a.y) / (b.y - a.y); if (Math.abs(a.z + (b.z - a.z) * u) < 0.06) out[n] = Math.max(out[n], SD[s] * (a.x + (b.x - a.x) * u)); });
  } } const end = out.length - 1; return { out, deep: Math.max(...out.map((x, i) => out[0] + ((out[end] - out[0]) * i) / end - x)), long };
};

/** The flank one sees between hip and armpit, triangle by triangle in the resting body: how large it is, and how its way up is made of its two edges */
const FLANKS = new Map(MEN.map((m) => [m, SD.map((q, s) => { const L: { T: number[]; area: number; u: number; v: number }[] = []; for (let t = 0; t < m.ix.length; t += 3) {
  const T = [m.ix[t], m.ix[t + 1], m.ix[t + 2]]; if (T.some((i) => m.region.getX(i) !== 1 || m.has(i, 'arm' + SIDES[s]) > 0.35)) continue; const [a, b, c] = T.map((i) => new V3().fromArray(m.P as Float32Array, i * 3)), mid = a.clone().add(b).add(c).divideScalar(3); b.sub(a); c.sub(a); const n = b.clone().cross(c), area = n.length() / 2; n.normalize();
  if (area < 1e-8 || q * mid.x < 0.1 || mid.y < 1 || mid.y > 1.3 || n.x * mid.x + n.z * mid.z < 0.5 * Math.hypot(mid.x, mid.z) /* the lining */) continue;
  const up = new V3(0, 1, 0).addScaledVector(n, -n.y).normalize(), bb = b.dot(b), bc = b.dot(c), cc = c.dot(c), D = bb * cc - bc * bc, x = up.dot(b), y = up.dot(c); L.push({ T, area, u: (x * cc - y * bc) / D, v: (y * bb - x * bc) / D });
} return L; })]));
/** So many times as far apart as in the resting body are the cross stripes of a shirt on that flank: 95 % of its cloth is drawn out less than that */
const stripes = (m: Man, s: number, k: number) => {
  const L = FLANKS.get(m)![s].map(({ T, area, u, v }) => { const a = m.point(T[0], k), b = m.point(T[1], k).sub(a), c = m.point(T[2], k).sub(a); return [b.multiplyScalar(u).addScaledVector(c, v).length(), area]; }).sort((p, q) => p[0] - q[0]), all = L.reduce((n, q) => n + q[1], 0); let sum = 0; return L.find((q) => (sum += q[1]) >= all * 0.95)?.[0] ?? 0;
};
/** how near the raised part of that arm comes to his head, m */
const clear = (m: Man, s: number) => { const third = (_: number, n: number) => n % 3 === 0, H_ = HEADS.get(m) ?? m.pick((i) => m.has(i, 'head') > 0.9).filter(third), arm = m.pick((i) => m.has(i, 'arm' + SIDES[s], 'fore' + SIDES[s], 'hand' + SIDES[s]) > 0.5).filter(third); HEADS.set(m, H_); const D = H_.map((i) => m.point(i, 1)); let d = 9; for (const i of arm) { const q = m.point(i, 1); if (q.y > 1.45) for (const o of D) d = Math.min(d, q.distanceToSquared(o)); } return Math.sqrt(d); }, HEADS = new Map<Man, number[]>();

console.log('\n1. DERİ VE KÜÇÜK KEMİKLER');
{
  let off = 0, wrong = 0, else_ = 0, least = 1e9; for (const m of MEN) { const [a, b] = m.skins, N = m.rig.list.map((x) => x.name); for (let i = 0; i < m.count; i++) {
    let sum = 0, near = false; for (let j = i * 4; j < i * 4 + 4; j++) { sum += b.W[j]; if (b.I[j] >= m.B.length) wrong++; if (a.W[j] && /^(arm|chest|spine|hand)/.test(N[a.I[j]])) near = true; } off = Math.max(off, Math.abs(sum - 255)); if (!near) for (let j = i * 4; j < i * 4 + 4; j++) if (a.W[j] !== b.W[j] || (a.W[j] && a.I[j] !== b.I[j])) else_++;
  } for (let k = 0; k < m.each * 2; k++) { let w = 0; for (let j = 0; j < b.W.length; j++) if (b.I[j] === m.first + k) w += b.W[j] / 255; least = Math.min(least, w); } }
  ok('ağırlıkların toplamı 255, her kemik var', off === 0 && wrong === 0, `${PLAYER.B.length} kemik`); ok('baş, bacak ve ön kol derisi değişmedi', else_ === 0, `${else_} fark`); ok('küçük kemiklerin hepsi iş görür', PLAYER.each === 7 && least > 1, `en az ${least.toFixed(1)} nokta`);
  let apart = 0; for (const p of [{ arF: 165, arA: 20, arT: -40, clU: 15 }, { arF: 90, arA: 10 }, { arF: -40, arA: 30, arT: 20 }, { arF: 20, arA: 128 }, { arF: 178, arA: 4, chF: -8 }]) { PLAYER.pose(toPose(p)); for (let k = 0; k < PLAYER.each; k++) { const a = new V3(0.03, -0.05, 0.02).applyMatrix4(PLAYER.B[PLAYER.first + k].matrixWorld), b = new V3(-0.03, -0.05, 0.02).applyMatrix4(PLAYER.B[PLAYER.first + PLAYER.each + k].matrixWorld); apart = Math.max(apart, Math.hypot(a.x + b.x, a.y - b.y, a.z - b.z)); } } ok('sol ve sağ omuz birbirinin aynası', apart < 1e-4, mm(apart));
  let held = 0; for (const m of MEN) for (const s of [0, 1]) { const J = m.rig.defs[m.rig.idx['arm' + SIDES[s]]].j, { I, W } = m.skins[1]; for (const i of m.loop[s]) { if (SD[s] * (m.P[i * 3] - J[0]) + m.P[i * 3 + 1] - J[1] <= 0) continue; for (let j = i * 4; j < i * 4 + 4; j++) if (I[j] === m.rig.idx.chest) held = Math.max(held, W[j] / 255); } } ok('göğüs omzun üstünü aşağıda tutmaz', held < 0.02, `en çok ${pc(held)}`);
}

console.log('\n2. KOLLAR AŞAĞIDAYKEN: duruş, yürüyüş, koşu. Yeni derinin eski yüzeye uzaklığı');
for (const m of [PLAYER, KEEPER]) {
  const near = m.shirt.filter((i) => Math.abs(m.P[i * 3]) > 0.1 && m.P[i * 3 + 1] > 1.12 && m.P[i * 3 + 1] < 1.52), all: number[] = []; for (const speed of [0, 1.5, 4, 8]) for (const phase of [0, 0.25, 0.5, 0.75]) {
    const p = newPose(); locomotion(p, phase, speed, 0, {}); m.pose(p); const was = near.map((i) => m.point(i, 0)), now = near.map((i) => m.point(i, 1)); for (const [n, q] of now.entries()) { if (n % 3) continue; let d = 9; for (const o of was) d = Math.min(d, o.distanceToSquared(q)); all.push(Math.sqrt(d)); }
  } ok(`${who(m)}: omuz ve koltuk altı yerinde`, at(all, 0.99) < 0.015 && at(all, 1) < 0.03, `noktaların %99'u ${mm(at(all, 0.99))}, en çok ${mm(at(all, 1))}`);
}

console.log('\n3. DİK KALKAN KOL: kolun altındaki çizgi bel ile kol ağzı arasında ne kadar geri kalır, omuz ne kadar yassılır, en uzun kenar  (parantezde önce)');
// A level arm must leave the shirt below it close to the ribs. Measure both
// flanks in chest space, from 1.24 to 1.30 m, before the sleeve begins.
for (const m of MEN) {
  let width = 0;
  for (const arA of [84, 88, 92]) {
    m.pose(toPose({ arA, arF: 2, foF: 8 }));
    for (const s of [0, 1]) {
      const { out } = notch(m, s, 1);
      HEIGHTS.forEach((y, i) => { if (y >= 1.24 && y <= 1.30) width = Math.max(width, out[i]); });
    }
  }
  ok(who(m) + ': the sleeve does not pull the ribs out', width > 0.175 && width < 0.228, mm(width));
}
const UP = [['ref_card', 1.5, 1], ['ref_indirect', 2, 1], ['flag_offside', 0.8, 1], ['ref_count', 0.8, 0]] as const; for (const m of MEN) for (const [clip, t, s] of [['ref_card', 0.86, 1] as const, ...UP]) {
  m.pose(sampleClip(CLIPS[clip], t, newPose())); const [a, b] = [notch(m, s, 0), notch(m, s, 1)], [x, y] = [thick(m, s, 0), thick(m, s, 1)];
  ok(`${who(m)}, ${clip} ${t.toFixed(2)} s`, m.high(s) > 0.85 && b.deep < 0.025 && y > 0.75 && y > x && b.long < a.long * 1.1, `çentik ${cm(b.deep)} (${cm(a.deep)}), omuz ${pc(y)} (${pc(x)}), kenar ${cm(b.long)} (${cm(a.long)})`);
}
for (const m of MEN) for (const [clip, t, s] of [UP[2], UP[3]]) { m.pose(sampleClip(CLIPS[clip], t, newPose())); console.log(`       ${who(m)}, ${clip}: ${ring(m, s)}`); }
PLAYER.pose(sampleClip(CLIPS.ref_card, 1.5, newPose())); { const u = PLAYER.v.u.uUp.value as THREE.Vector2; ok('gölgelendirici hangi kolun kalktığını bilir', u.y > 0.95 && u.x < 0.05, `sol ${u.x.toFixed(2)}, sağ ${u.y.toFixed(2)}`); }
{ // the cross stripes: on the flank that is pulled up they lie further apart, but nowhere further than under the card, which is the pose that has been looked at, and from far away no further than from near by
  const all = MEN.map((m) => UP.map(([clip, t, s]) => { m.pose(sampleClip(CLIPS[clip], t, newPose())); return stripes(m, s, 1); }));
  for (const [i, m] of MEN.entries()) ok(`${who(m)}: enine çizgiler karttakinden fazla açılmaz`, all[i].every((x) => x > 1 && x < 2.5 && x < all[i][0] * 1.05), UP.map(([clip], n) => `${clip} ${all[i][n].toFixed(2)}`).join(', ') + ' kat');
  ok('uzak formada yakındakinden fazla açılmaz', [0, 2].every((i) => all[i].every((x, n) => all[i + 1][n] < x * 1.1)), `en çok ${Math.max(...[0, 2].flatMap((i) => all[i].map((x, n) => all[i + 1][n] / x))).toFixed(2)} katı`);
  let air = 9, where = ''; for (const [clip, , s] of UP.slice(1)) for (let t = 0; t <= Math.min(2, CLIPS[clip].dur); t += 0.05) { PLAYER.pose(sampleClip(CLIPS[clip], t, newPose())); const d = clear(PLAYER, s); if (d < air) { air = d; where = `${clip} ${t.toFixed(2)} s`; } } ok('kalkan kol başa değmez', air > 0.015, `en az ${cm(air)} (${where})`);
  const p = sampleClip(CLIPS.flag_offside, 0.8, newPose()), R = PLAYER.rig, hand = R.wq[R.idx.handR], q = new THREE.Quaternion(); PLAYER.pose(p); q.copy(hand); for (const [n, x] of [['arFR', 174], ['arAR', 3], ['arTR', 6], ['foTR', 0], ['clUR', 0]] as const) p[CH[n]] = x; PLAYER.pose(p); ok('bayrağın bezi eskisi gibi enli görünür: eli aynı durur', q.angleTo(hand) * DEG < 12, `${(q.angleTo(hand) * DEG).toFixed(0)}° fark`);
}

console.log('\n4. BÜTÜN HAREKETLER: kutlama, penaltı, taç, kaleci, hakem');
{
  const L: { n: string; now: number; was: number; wide: number; ring: string; far: number; farN: string }[] = []; for (const c of Object.values(CLIPS)) {
    if (c.name.endsWith('_M')) continue; const keeper = c.name.startsWith('gk'), m = keeper ? KEEPER : PLAYER, small = MEN[keeper ? 3 : 1], o = { n: '', now: 9, was: 9, wide: 0, ring: '', far: 9, farN: '' }, top = { y: 0.3, t: 0, s: 0 }; for (let t = 0; t <= c.dur; t += 0.04) {
      const p = sampleClip(c, t, newPose()); m.rig.apply(p); if (m.high(0) < 0.3 && m.high(1) < 0.3) continue; m.matrices(); small.pose(p); for (const s of [0, 1]) {
        if (m.high(s) < 0.3) continue; if (m.high(s) > top.y) Object.assign(top, { y: m.high(s), t, s }); const x = thick(m, s, 1), y = thick(small, s, 1), n = `${c.name} ${t.toFixed(2)} s ${s ? 'sağ' : 'sol'}`; o.was = Math.min(o.was, thick(m, s, 0)); if (x < o.now) { o.now = x; o.n = n; o.ring = ring(m, s); } if (y < o.far) { o.far = y; o.farN = n; }
      }
    } if (o.n) { m.pose(sampleClip(c, top.t, newPose())); o.wide = stripes(m, top.s, 1); L.push(o); }
  } L.sort((a, b) => a.now - b.now); ok('hiçbir kalkık kolda omuz yassılmaz', L.length > 10 && L[0].now > 0.7, `${L.length} harekette en az ${pc(L[0].now)} (${L[0].n}); önce ${pc(Math.min(...L.map((o) => o.was)))}`); console.log('       en çok değişenler: ' + [...L].sort((a, b) => a.was - b.was).slice(0, 8).map((o) => `${o.n.split(' ')[0]} ${pc(o.was)} → ${pc(o.now)}`).join(', ')); console.log('       enine çizgileri en çok açılanlar: ' + [...L].sort((a, b) => b.wide - a.wide).slice(0, 6).map((o) => `${o.n.split(' ')[0]} ${o.wide.toFixed(2)} kat`).join(', '));
  console.log('       en yassı kalanlar: ' + L.slice(0, 8).map((o) => `${o.n} ${pc(o.now)}`).join(', ')); for (const o of L.slice(0, 3)) console.log(`         ${o.n}: ${o.ring}`); console.log('       uzak formada en yassı kalanlar (bilgi, sınırı yok): ' + [...L].sort((a, b) => a.far - b.far).slice(0, 8).map((o) => `${o.farN} ${pc(o.far)}`).join(', '));
  // an arm that goes up across his breast: the side of his shirt stays on his ribs, it is not drawn into them
  let into = 0, at_ = ''; const side = SD.map((q, s) => KEEPER.shirt.filter((i) => q * KEEPER.P[i * 3] > 0.16 && KEEPER.P[i * 3 + 1] > 1.2 && KEEPER.P[i * 3 + 1] < 1.3 && Math.abs(KEEPER.P[i * 3 + 2]) < 0.06 && KEEPER.has(i, 'arm' + SIDES[s]) < 0.05)); for (const name of ['gk_low', 'gk_mid', 'gk_top']) for (let t = 0; t <= CLIPS[name].dur; t += 0.04) { KEEPER.pose(sampleClip(CLIPS[name], t, newPose())); for (const s of [0, 1]) { if (KEEPER.high(s) < 0.1) continue; for (const i of side[s]) { const d = SD[s] * (KEEPER.P[i * 3] - KEEPER.point(i, 1).applyMatrix4(KEEPER.seen).x); if (d > into) { into = d; at_ = `${name} ${t.toFixed(2)} s ${s ? 'sağ' : 'sol'}`; } } } }
  ok('göğsün önünden kalkan kol yanını kaburgaya çekmez', side.every((q) => q.length > 0) && into < 0.045, `en çok ${cm(into)} içeri (${at_}), ${side.map((q) => q.length).join(' ve ')} nokta`);
  // the turn of an arm about its length is only known up to a whole circle, and in an arm that points straight away from where it hangs in the sculpt not at all: nowhere may the sleeve leap because of that
  let leap = 0, where = '', most = 0, whose = ''; const was = SIDES.map(() => [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()]); for (const c of Object.values(CLIPS)) for (let i = 0; i * DT <= c.dur; i++) { PLAYER.rig.apply(sampleClip(c, i * DT, newPose())); for (const s of [0, 1]) {
    const k = PLAYER.first + s * PLAYER.each, own = PLAYER.rig.bones.by['arm' + SIDES[s]].quaternion; PLAYER.B[k].updateMatrix(); const mid = PLAYER.B[k + 1].quaternion, cap = PLAYER.B[k + PLAYER.each - 1].quaternion, turn = (PLAYER.B[k].quaternion.angleTo(mid) / 0.3) * DEG; if (turn > most) { most = turn; whose = `${c.name} ${(i * DT).toFixed(2)} s`; } if (i) { const d = (Math.max(mid.angleTo(was[s][0]), cap.angleTo(was[s][2])) - 2 * own.angleTo(was[s][1])) * DEG; if (d > leap) { leap = d; where = `${c.name} ${(i * DT).toFixed(2)} s ${s ? 'sağ' : 'sol'}`; } } was[s][0].copy(mid); was[s][1].copy(own); was[s][2].copy(cap);
  } } ok('kol ağzı ve omuz bir kareden ötekine sıçramaz', leap < 45, `kolun iki katından en çok ${leap.toFixed(0)}° fazla${where && ` (${where})`}; kendi çevresinde en çok ${most.toFixed(0)}° (${whose})`);
}

/** how long the scene of a card takes in app.ts, and from when on it may be skipped, s */
const SCENE = (() => { const app = readFileSync(ROOT + 'src/app.ts', 'utf8'), [, red, yellow] = /d: e\.card === 2 \? ([\d.]+) : ([\d.]+)/.exec(app)!.map(Number), [, skip] = /cuts\[0\]\.t > ([\d.]+) && !steer/.exec(app)!.map(Number); return { red, yellow, skip }; })();
console.log('\n5. KART: elde, dik, başa değmeden');
{
  const m = PLAYER, R = m.rig, card = new THREE.Object3D(), small = R.list.length + 5, I = m.skins[1].I, Wt = m.skins[1].W, share = (i: number, from: number, to: number) => { let w = 0; for (let j = i * 4; j < i * 4 + 4; j++) if (I[j] >= from && I[j] < to) w += Wt[j] / 255; return w; }; hold(card, R.bones.by.handR);
  m.pose(sampleClip(CLIPS.ref_card, 1.5, newPose())); const back = card.matrixWorld.clone().invert(), own = m.pick((i) => m.has(i, 'handR') > 0.98).map((i) => ({ thumb: share(i, small + 3, small + 5) > 0.5, finger: share(i, small, small + 3) > 0.5, p: m.point(i, 1).applyMatrix4(back) })).filter(({ p }) => Math.abs(p.x) < CARD.WIDE / 2 - 0.002 && Math.abs(p.y) < CARD.HIGH / 2 - 0.002);
  const T = own.filter((q) => q.thumb).map((q) => q.p.z), F = own.filter((q) => q.finger).map((q) => q.p.z), O = own.filter((q) => !q.thumb).map((q) => q.p.z), front = Math.min(...T), behind = Math.max(...F), all = Math.max(...O);
  ok('başparmak önünde durur ve değer', T.length > 3 && Math.abs(front) < 0.003, `${mm(front)}, kartın üstünde ${T.length} nokta`); ok('parmaklar arkasında durur ve değer', F.length > 10 && Math.abs(behind) < 0.003, `${mm(behind)}, ${F.length} nokta`); ok('avuç da içinden geçmez', all < 0.003, mm(all));
  let up = 1, face = 1; for (let t = 0.9; t < 2.14; t += 0.05) { m.pose(sampleClip(CLIPS.ref_card, t, newPose())); up = Math.min(up, new V3().setFromMatrixColumn(card.matrixWorld, 1).y); face = Math.min(face, new V3().setFromMatrixColumn(card.matrixWorld, 2).z); } ok('dik durur ve karşısındakine bakar', up > 0.9 && face > 0.85, `diklikten en çok ${(Math.acos(up) * DEG).toFixed(0)}°, ondan ${(Math.acos(face) * DEG).toFixed(0)}° sapar`);

  // as in the match: the clip begins 0.12 s in (app.ts), on a man who has just stood there
  const b = new Body(m.v), C = newCue(), head = m.pick((i) => m.has(i, 'head') > 0.9).filter((_, n) => n % 3 === 0), arm = m.pick((i) => m.has(i, 'armR', 'foreR', 'handR') > 0.5).filter((_, n) => n % 3 === 0), corners = [-1, 1].flatMap((x) => [-1, 0, 1].map((y) => [x, y])); C.look.set(0, 1.7, 2.1);
  let air = 9, when = 0, fast = 0, seen = 0; const was = new V3(), ends: V[] = [], night = 0.12 + SCENE.yellow + 0.31, pocket = new V3(); for (let i = -40; i < 215; i++) {
    const t = 0.12 + i * DT, on = i >= 0 && t < 3.2; C.clip = on ? 'ref_card' : ''; C.t = on ? t : 0; b.update(DT, C, i * DT); m.matrices(); const h = R.wp[R.idx.handR]; if (i > 0) fast = Math.max(fast, h.distanceTo(was) / DT); was.copy(h); if (Math.abs(t - night) <= DT / 2) pocket.copy(h); const shown = drawn({ clip: C.clip, t: C.t }); if (shown) { seen++; if (!ends.length) ends.push(h.clone()); ends[1] = h.clone(); }
    if (i < 0 || i % 3) continue; const Q = arm.map((n) => m.point(n, 1)); if (shown) for (const [x, y] of corners) Q.push(new V3((x * CARD.WIDE) / 2, (y * CARD.HIGH) / 2, 0).applyMatrix4(card.matrixWorld)); const D = head.map((n) => m.point(n, 1)); let d = 9; for (const q of Q) if (q.y > 1.45) for (const o of D) d = Math.min(d, q.distanceToSquared(o)); if (Math.sqrt(d) < air) { air = Math.sqrt(d); when = t; }
  }
  ok('kol, el ve kart başa girmez', air > 0.015, `en az ${cm(air)} (${when.toFixed(2)} s)`); ok('el yumuşak gider, sıçramaz', fast < 8, `${fast.toFixed(1)} m/s`);
  ok('kart cepte belirir, cepte kaybolur', ends.length > 1 && ends.every((h) => h.y > 1.1 && h.y < 1.45 && Math.abs(h.x) < 0.16 && h.z > 0.08 && h.z < 0.36), ends.map((h) => `${cm(h.x)} ${cm(h.y)} ${cm(h.z)}`).join('  ve  ')); ok('ve arada yeterince uzun görünür', seen * DT > 2 && !drawn({ clip: 'ref_direct', t: 1 }) && !drawn({ clip: '', t: 1 }), `${(seen * DT).toFixed(1)} s`);
  ok('sarının sahnesi kararınca eli cebine varmıştır', ends.length > 1 && pocket.distanceTo(ends[1]) < 0.05, `sahne ${SCENE.yellow} s, cebe ${cm(pocket.distanceTo(ends[1] ?? was))}`);
  // taken from him in the middle of it: the arm sinks, it does not stay up there without a card
  const a = new Body(m.v); let high = 0, low = 9; for (let i = -20; i < 110; i++) { const t = 0.12 + i * DT, on = i >= 0 && t < 1.4; C.clip = on ? 'ref_card' : ''; C.t = on ? t : 0; a.update(DT, C, i * DT); const { y } = R.wp[R.idx.handR]; if (on) high = Math.max(high, y); if (t > 1.4 + 0.31) low = Math.min(low, y); } ok('yarıda kesilirse kolu havada kalmaz', high > 1.7 && low < 1.2, `el ${cm(high)} > ${cm(low)}`);
}

console.log('\n6. GÖZLERİ OYUNCUDA: sarıda, oyundan atılanda, top yandayken');
{
  const { Actors } = await import('../src/game/actors.ts'), { Sim } = await import('../src/game/sim.ts'), { STYLES } = await import('../src/game/styles.ts'), CAM = new THREE.PerspectiveCamera();
  /** degrees between where his face points and the man, at the end of a second and a half */
  const looks = (off: boolean, booked: boolean) => {
    const S = new Sim({ half: 80, difficulty: 0.76, seed: 21, human: true, style: STYLES[1] }, [0.86, 0.78]), A = new Actors(S, TEAMS[0], TEAMS[1]), p = S.ps[5], r = S.refs[0]; S.setPhase('play'); S.putBall(8, -20); S.dead('freekick', 1, 8, -20, 'foul'); S.events.length = 0; S.foul = null; Object.assign(p, { x: 10, z: 0, vx: 0, vz: 0, off, leave: off ? 0.01 : 0 }); Object.assign(r, { x: 7.9, z: -0.4, vx: 0, vz: 0, face: Math.atan2(2.1, 0.4), clip: 'ref_card', t: 0.12 }); if (booked) A.booked = p; A.sync(true);
    for (let i = 0; i < 90; i++) { A.prev(); r.t += DT; S.phaseT = DT; A.update(DT, 1, CAM, i * DT, 900); } const b = A.a[22], f = new V3(0, 0, 1).applyQuaternion(b.view.rig.wq[b.view.rig.idx.head]), a = Math.atan2(f.x, f.z) + b.view.root.rotation.y - Math.atan2(2.1, 0.4); return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * DEG;
  };
  const yellow = looks(false, true), red = looks(true, true), ball = looks(true, false); ok('yüzü kart gösterdiği oyuncuya döner', yellow < 15 && red < 15, `sarı ${yellow.toFixed(0)}°, kırmızı ${red.toFixed(0)}°; ona bakmasa ${ball.toFixed(0)}°`);
}

console.log('\n7. KART MAÇIN İÇİNDE: sahne kapalı, atlanmış, sarı ve kırmızı sonuna kadar');
{
  const { Sim } = await import('../src/game/sim.ts'), { STYLES } = await import('../src/game/styles.ts'), { signal } = await import('../src/game/officials.ts'), { newInput } = await import('../src/game/types.ts'), ON = 1.05 /* here app.ts begins its blink, and 0.28 to 0.34 s later it is quite dark */, I = newInput();
  /** The match from the whistle on, held up for `scene` seconds as app.ts does it. Where does the card go? `other` = another signal comes while he still has it in his hand */
  const match = (kind: 'freekick' | 'penalty' | 'throwin', x: number, z: number, scene: number, other: boolean) => {
    const S = new Sim({ half: 80, difficulty: 0.76, seed: 21, human: false, style: STYLES[1] }, [0.86, 0.78]), r = S.refs[0], o = { gone: [] as string[], back: false, dark: 0, wall: false, stuck: true }; let on = -1, cut = scene > 0; S.setPhase('play'); S.putBall(x, z); S.dead(kind, 1, x, z, kind === 'throwin' ? '' : 'foul'); S.events.length = 0; Object.assign(r, { vx: 0, vz: 0, clip: 'ref_card', t: 0.12 });
    for (let i = 0; i < 240; i++) {
      if (cut && S.phase === 'dead') { if (i * DT < scene) S.phaseT = 0; else { S.phaseT = ON; cut = false; } } if (on < 0 && S.phase === 'dead' && S.phaseT >= ON) on = i; const was = drawn(r), { phase } = S, t = r.t; if (other && was && i === 100) signal(r, 'ref_advantage');
      S.step(DT, I); S.events.length = 0; const begun = phase === 'dead' && S.phase === 'setpiece'; if (begun && !o.dark) { o.dark = (i - on + 1) * DT; o.wall = !!S.set?.wall; } if (was && !drawn(r)) o.gone.push(t + DT > CARD.TO - 1e-6 ? 'cep' : begun && kind !== 'throwin' ? 'karanlık' : `${t.toFixed(2)} s`); if (!was && drawn(r) && o.gone.length) o.back = true;
    }
    o.stuck = r.clip === 'ref_card'; return o;
  };
  for (const [name, kind, x, z] of [['uzak serbest vuruş', 'freekick', 8, -20], ['barajlı serbest vuruş', 'freekick', -30, 6], ['penaltı', 'penalty', -39, 0], ['taç', 'throwin', 8, -32]] as const) {
    const L = [0, SCENE.skip, SCENE.yellow, SCENE.red].flatMap((s) => [false, true].map((other) => match(kind, x, z, s, other))), dark = L.map((o) => o.dark); ok(`${name}: kart ya cebine girer ya karanlıkta gider`, L.every((o) => o.gone.length === 1 && /^[ck]/.test(o.gone[0]) && !o.back), ['kapalı', 'atlanmış', 'sarı', 'kırmızı'].map((n, i) => `${n} ${L[i * 2].gone.join()}`).join(', '));
    ok(`${name}: sonra hakem serbesttir`, L.every((o) => !o.stuck) && (kind === 'throwin' || dark.every((d) => d > 0.279 && d < 0.341)) && (name[0] !== 'b' || L.every((o) => o.wall)), kind === 'throwin' ? '' : `yerler perde indikten ${Math.min(...dark).toFixed(2)}-${Math.max(...dark).toFixed(2)} s sonra değişir`);
  }
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi tamam'); process.exit(bad ? 1 : 0);
