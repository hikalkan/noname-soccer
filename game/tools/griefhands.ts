// node --experimental-transform-types tools/griefhands.ts [maç sayısı] - gol yiyen başını ellerinin arasına alınca eller başın içine giriyor mu, havada mı kalıyor
// Gerçek deri, gerçek saç, gerçek iskelet: elin ve ön kolun her noktası başın yüzeyine göre ölçülür. Önce tek tek hareketler, sonra botların maçlarındaki goller ve penaltı atışları. Resimler: art/cache/portrait/eller.png
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), W = globalThis as any, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI; type V = THREE.Vector3; let dice = new Rng(5); Math.random = () => dice.next();
registerHooks({ load(url, ctx, next) {
  if (url.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' }; if (/\/src\/.*\.json$/.test(url)) return { format: 'module', shortCircuit: true, source: 'export default ' + readFileSync(fileURLToPath(url), 'utf8') };
  if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx); return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
} });
const pen: any = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 1 }) : /Gradient$|Pattern$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
W.window = W; W.document = { createElement: () => ({ width: 1, height: 1, getContext: () => pen }) }; THREE.TextureLoader.prototype.loadAsync = (async () => new THREE.Texture()) as any;
W.fetch = async (u: string) => { const b = readFileSync(ROOT + 'public' + u); return { json: async () => JSON.parse(b.toString()), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
const { HAIRS, loadPlayers, PlayerView } = await import('../src/player/view.ts'), { TEAMS } = await import('../src/player/kit.ts'), { Body, newCue } = await import('../src/player/body.ts'), { CLIPS } = await import('../src/player/clips.ts'), { Headhold } = await import('../src/player/headhold.ts'); await loadPlayers();
const own = (i: number, n: number) => { const x = Math.sin(i * 12.9898 + n * 78.233 + 4.1) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
const view = (hair: string | null, f = 3, keeper = false) => new PlayerView(TEAMS[0].kit, { face: [own(f, 1), own(f, 2), own(f, 3), own(f, 4)], skin: 0, hair, hairColor: '#222222', beard: 0, fade: 0.9, boots: '#222222', height: 1, bulk: 1, num: 9, name: '', keeper });
type View = ReturnType<typeof view>; const SIDES = ['L', 'R'], SD = [1, -1], H = Math.SQRT1_2;

// ------------------------------------------------------------------ how far out his head goes, seen from the middle of his skull: the skin alone, and with his hair
const MID = new V3(0, 0.115, -0.01), CELL = 2 / DEG, ROWS = 90, COLS = 180;
const cell = (d: V) => { const l = d.length() || 1; return Math.min(ROWS - 1, Math.floor(Math.acos(d.y / l) / CELL)) * COLS + (Math.floor((Math.atan2(d.x, d.z) + Math.PI * 2) / CELL) % COLS); };
function dome(v: View) {
  const a = new V3(), b = new V3(), c = new V3(), p = new V3(), J = v.rig.defs.find((d: any) => d.n === 'head')!.j, h = v.rig.idx.head, S = v.rig.bones.by.head.scale;
  const add = (R: Float32Array, g: THREE.BufferGeometry, off: number[], hair: boolean) => {
    const P = g.attributes.position, ix = g.index!.array, I = g.attributes.skinIndex, Wt = g.attributes.skinWeight, on = (i: number) => { if (hair) return true; let w = 0; for (let k = 0; k < 4; k++) if (I.getComponent(i, k) === h) w += Wt.getComponent(i, k); return w > 0.9; };
    for (let t = 0; t < ix.length; t += 3) {
      if (![0, 1, 2].every((k) => on(ix[t + k]))) continue; [a, b, c].forEach((q, k) => { const i = ix[t + k]; q.set(P.getX(i) - off[0], P.getY(i) - off[1], P.getZ(i) - off[2]).sub(MID).multiply(S); });
      const n = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / 0.0015)); for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { p.copy(a).multiplyScalar((n - i - j) / n).addScaledVector(b, i / n).addScaledVector(c, j / n); const q = cell(p); R[q] = Math.max(R[q], p.length()); }
    } return R;
  };
  const skin = add(new Float32Array(ROWS * COLS), v.mesh.geometry, J, false); return { skin, all: v.hair ? add(skin.slice(), v.hair.geometry, [0, 0, 0], true) : skin };
}
interface Look { /** m of air between him and the nearest point of that hand: over his skin, over his hair, and the same for the forearm. Less than nothing = inside */ skin: number; hair: number; fore: number; /** the mean over palm and fingers */ palm: number; tips: number; /** degrees */ wrist: number; elbow: number; /** the palm, seen from his skull, and the hand, seen from his chest */ on: V; hand: V }
/** a man with his skin */
function man(v: View) {
  v.setLod(0); const R = dome(v), g = v.mesh.geometry, P = g.attributes.position, N = g.attributes.normal, I = g.attributes.skinIndex, Wt = g.attributes.skinWeight, rig = v.rig, n = rig.list.length, S = rig.bones.by.head.scale, B = v.mesh.skeleton.bones, inv = v.mesh.skeleton.boneInverses, M = B.map(() => new THREE.Matrix4()), t = new V3(), q = new THREE.Quaternion(), o = new V3();
  /** the resting place of a point in its hand: along it, out of its palm, towards its thumb */
  const inHand = (i: number, s: number) => { const J = rig.defs[rig.idx['hand' + SIDES[s]]].j, x = SD[s] * (P.getX(i) - J[0]), y = P.getY(i) - J[1]; return new V3(H * (x - y), -H * (x + y), P.getZ(i) - J[2]); };
  const part = SIDES.map((name, s) => {
    const hand: number[] = [], fore: number[] = [], h = rig.idx['hand' + name], e = rig.idx['fore' + name], small = [n + s * 5, n + s * 5 + 5];
    for (let i = 0; i < P.count; i++) { let a = 0, b = 0; for (let j = 0; j < 4; j++) { const x = I.getComponent(i, j), w = Wt.getComponent(i, j); if (x === h || (x >= small[0] && x < small[1])) a += w; else if (x === e) b += w; } if (a > 0.6) hand.push(i); else if (a + b > 0.9) fore.push(i); }
    const flat = hand.filter((i) => -H * (SD[s] * N.getX(i) + N.getY(i)) > 0.6), palm = new Set(flat.filter((i) => { const r = inHand(i, s); return r.x > 0.02 && r.x < 0.085 && r.z < 0.045; })), tips = new Set(flat.filter((i) => inHand(i, s).x > 0.09)); return { hand, fore, palm, tips };
  });
  const pose = () => { const r = rig.bones.root; r.parent?.matrixWorld.identity(); r.updateMatrixWorld(true); B.forEach((b: any, i: number) => M[i].multiplyMatrices(b.matrixWorld, inv[i])); };
  const skin = (i: number, o: V) => { o.set(0, 0, 0); for (let j = 0; j < 4; j++) { const w = Wt.getComponent(i, j); if (w) o.addScaledVector(t.set(P.getX(i), P.getY(i), P.getZ(i)).applyMatrix4(M[I.getComponent(i, j)]), w); } return o; };
  /** a point of him seen from the middle of his skull */
  const seen = (o: V) => o.sub(rig.wp[rig.idx.head]).applyQuaternion(q.copy(rig.wq[rig.idx.head]).invert()).sub(t.copy(MID).multiply(S));
  const look = (s: number): Look => {
    const { hand, fore, palm, tips } = part[s], K = rig.idx, a = rig.wp[K['arm' + SIDES[s]]], b = rig.wp[K['fore' + SIDES[s]]], c = K['hand' + SIDES[s]], L: Look = { skin: 9, hair: 9, fore: 9, palm: 0, tips: 0, wrist: 0, elbow: 0, on: new V3(), hand: new V3() };
    for (const i of hand) { seen(skin(i, o)); const l = o.length(), k = cell(o), d = l - R.all[k]; L.skin = Math.min(L.skin, l - R.skin[k]); L.hair = Math.min(L.hair, d); if (palm.has(i)) L.palm += d / palm.size; if (tips.has(i)) L.tips += d / tips.size; }
    for (const i of fore) { seen(skin(i, o)); L.fore = Math.min(L.fore, o.length() - R.all[cell(o)]); }
    L.wrist = 2 * Math.acos(Math.min(1, Math.abs(rig.list[c].quaternion.w))) * DEG; L.elbow = b.clone().sub(a).angleTo(rig.wp[c].clone().sub(b)) * DEG; seen(L.on.set(SD[s] * H * 0.055, -H * 0.055, 0).applyQuaternion(rig.wq[c]).add(rig.wp[c])); L.hand.copy(rig.wp[c]).sub(rig.wp[K.chest]); return L;
  };
  return { v, rig, part, pose, skin, look };
}
type Man = ReturnType<typeof man>;

// ------------------------------------------------------------------ a picture of it, without a browser
interface Tile { W: number; H: number; px: Uint8Array }
/** his head and arms from one side, `turn` = degrees his face is turned from the lens */
function shoot(m: Man, turn: number, size = 230, fine = 370): Tile {
  const W = size, H2 = size, px = new Uint8Array(W * H2 * 3).fill(120), deep = new Float32Array(W * H2).fill(-9); m.v.setLod(0); const g = m.v.mesh.geometry, C = m.rig.wp[m.rig.idx.head].clone().add(new V3(0, 0.04, 0)), q = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), -turn / DEG), sun = new V3(0.4, 0.7, 0.6).normalize(), hands = new Set(m.part.flatMap((p) => p.hand));
  const draw = (P: V[], ix: ArrayLike<number>, color: (i: number) => number[]) => {
    for (let t = 0; t < ix.length; t += 3) {
      const [a, b, c] = [P[ix[t]], P[ix[t + 1]], P[ix[t + 2]]], N = b.clone().sub(a).cross(c.clone().sub(a)).normalize(), l = 0.35 + 0.65 * Math.max(0, N.dot(sun)), k = color(ix[t]), s = (p: V) => [p.x * fine + W / 2, H2 / 2 - p.y * fine], [A, B, D] = [s(a), s(b), s(c)], area = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]); if (Math.abs(area) < 1e-9) continue;
      for (let y = Math.max(0, Math.ceil(Math.min(A[1], B[1], D[1]) - 0.5)); y <= Math.min(H2 - 1, Math.max(A[1], B[1], D[1]) - 0.5); y++) for (let x = Math.max(0, Math.ceil(Math.min(A[0], B[0], D[0]) - 0.5)); x <= Math.min(W - 1, Math.max(A[0], B[0], D[0]) - 0.5); x++) {
        const X = x + 0.5, Y = y + 0.5, v = ((X - A[0]) * (D[1] - A[1]) - (Y - A[1]) * (D[0] - A[0])) / area, w = ((B[0] - A[0]) * (Y - A[1]) - (B[1] - A[1]) * (X - A[0])) / area; if (v < 0 || w < 0 || v + w > 1) continue; const z = a.z * (1 - v - w) + b.z * v + c.z * w, i = y * W + x; if (z <= deep[i]) continue; deep[i] = z; for (let j = 0; j < 3; j++) px[i * 3 + j] = Math.min(255, k[j] * l * 1.15);
      }
    }
  };
  const turned = (o: V) => o.sub(C).applyQuaternion(q), region = g.attributes.region; m.pose(); draw(Array.from({ length: g.attributes.position.count }, (_, i) => turned(m.skin(i, new V3()))), g.index!.array, (i) => (hands.has(i) ? [250, 190, 130] : region.getX(i) === 0 ? [215, 165, 140] : [90, 110, 190]));
  if (m.v.hair) { const h = m.v.hair.geometry.attributes.position, M = m.rig.bones.by.head.matrixWorld; draw(Array.from({ length: h.count }, (_, i) => turned(new V3(h.getX(i), h.getY(i), h.getZ(i)).applyMatrix4(M))), m.v.hair.geometry.index!.array, () => [70, 50, 40]); } return { W, H: H2, px };
}
function save(name: string, all: Tile[], cols: number) {
  const { W, H } = all[0], rows = Math.ceil(all.length / cols), w = cols * W, h = rows * H, raw = Buffer.alloc((w * 3 + 1) * h, 60); for (let y = 0; y < h; y++) raw[y * (w * 3 + 1)] = 0;
  all.forEach((t, n) => { for (let y = 0; y < H; y++) raw.set(t.px.subarray(y * W * 3, (y + 1) * W * 3), (Math.floor(n / cols) * H + y) * (w * 3 + 1) + 1 + (n % cols) * W * 3); });
  const part = (t: string, d: Buffer) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc32(b) >>> 0, b.length + 4); return o; }, I = Buffer.alloc(13); I.writeUInt32BE(w, 0); I.writeUInt32BE(h, 4); I.set([8, 2, 0, 0, 0], 8);
  const dir = new URL('../art/cache/portrait/', import.meta.url); mkdirSync(dir, { recursive: true }); writeFileSync(new URL(name + '.png', dir), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', I), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))]));
}

// ------------------------------------------------------------------ what is counted
let bad = 0; const ok = (name: string, good: boolean, note: string) => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); }, mm = (x: number) => (x * 1000).toFixed(1) + ' mm';
/** the arms a clip lays on his head, and between which seconds they have to lie there */
const LIES: Record<string, { from: number; to: number; arms: number[]; wipes?: boolean }> = { handshead: { from: 0.55, to: Infinity, arms: [0, 1] }, g_head: { from: 0.5, to: 1.14, arms: [0, 1] }, g_wipe: { from: 0.55, to: 1.0, arms: [1], wipes: true } };
const lies = (clip: string, t: number) => { const c = LIES[clip.replace('_M', '')]; return c && t >= c.from && t <= c.to ? { ...c, arms: c.wipes && clip.endsWith('_M') ? [0] : c.arms } : null; };
/** the worst of many pictures, and where it was */
class Worst { v: number; at = ''; n = 0; constructor(private sign: 1 | -1) { this.v = sign * Infinity; } add(x: number, at: string) { this.n++; if (this.sign * x < this.sign * this.v) { this.v = x; this.at = at; } } text(f = mm) { return this.n ? `${f(this.v)}  (${this.at})` : 'ölçülmedi'; } }
const deg = (x: number) => x.toFixed(0) + '°', ms = (x: number) => x.toFixed(1) + ' m/s';
const tally = () => ({ skin: new Worst(1), hair: new Worst(1), fore: new Worst(1), near: new Worst(-1), palm: new Worst(-1), tips: new Worst(-1), slip: new Worst(-1), wrist: new Worst(-1), elbow: new Worst(-1), pace: new Worst(-1), held: 0 }); type Tally = ReturnType<typeof tally>;
/** one man from picture to picture */
class Watch {
  private was: Look[] = []; private spot: V[] = []; private clip = ''; private since = 0; private late = false; private begun = false;
  constructor(private m: Man, private T: Tally, private name: string) {}
  see(clip: string, t: number, dt: number) {
    const { m, T } = this, at = `${this.name} ${clip || 'boş'} ${t.toFixed(2)} s`; m.pose(); if (clip !== this.clip) { this.spot = []; this.since = 0; this.late = t > 0.1; } else this.since += dt; this.clip = clip; const on = this.late && this.since < 0.5 /* his foot was still busy with the ball when it began */ ? null : lies(clip, t); if (on) T.held++;
    for (const s of [0, 1]) {
      const L = m.look(s), P = this.was[s], where = `${at} ${s ? 'sağ' : 'sol'}`; T.skin.add(L.skin, where); T.hair.add(L.hair, where); T.fore.add(L.fore, where); if (P && dt && (this.begun ||= !!LIES[clip.replace('_M', '')]) && clip !== 'pound' /* a fist into the turf is meant to be fast */) T.pace.add(L.hand.distanceTo(P.hand) / dt, where); this.was[s] = L; if (!on?.arms.includes(s)) continue;
      T.near.add(L.hair, where); T.palm.add(L.palm, where); T.tips.add(L.tips, where); T.wrist.add(L.wrist, where); T.elbow.add(L.elbow, where); if (!on.wipes) T.slip.add(L.on.distanceTo((this.spot[s] ??= L.on.clone())), where);
    }
  }
}
/** skin gives way a little and hair more, but a hand is never in his head */
const SKIN = -0.002, HAIR = -0.006, /** m: it touches him, and palm and fingers lie on him */ TOUCH = 0.004, FLAT = 0.03;
function judge(T: Tally) {
  ok('el başın içine girmez: deri', T.skin.v > SKIN, T.skin.text()); ok('el saçın içine gömülmez', T.hair.v > HAIR, T.hair.text()); ok('ön kol başa girmez', T.fore.v > 0, T.fore.text());
  ok('tutarken boşta kalmaz: en yakın nokta', T.held > 0 && T.near.v < TOUCH, `${T.near.text()}, ${T.held} kare`); ok('avuç ve parmaklar yatar: ortalama boşluk', T.palm.v < FLAT && T.tips.v < FLAT, `avuç ${T.palm.text()}, parmak ${T.tips.text()}`);
  ok('baş dönerken avuç yerinden kaymaz', T.slip.v < 0.002, T.slip.text()); ok('bilek ve dirsek kırılmaz', T.wrist.v < 65 && T.elbow.v < 145, `${T.wrist.text(deg)}, ${T.elbow.text(deg)}`); ok('el sıçramaz (sınır joyhands.ts ile aynı)', T.pace.v < 17, T.pace.text(ms));
}

// ------------------------------------------------------------------ 1. one after the other
/** what he does from which second on: clip, m/s, and where the thing he looks at is, radians to his left and m up */
type Act = [from: number, clip: string, speed?: number, side?: (t: number) => number, up?: number];
function play(m: Man, acts: Act[], end: number, T: Tally | null, name = '', hz = 60, each?: (t: number) => void) {
  const dt = 1 / hz, b = new Body(m.v), h = new Headhold(), C = newCue(), w = T && new Watch(m, T, name); let z = 0, k = 0, v = 0;
  for (let i = -Math.round(hz / 2); i * dt < end; i++) {
    const t = i * dt; while (acts[k + 1] && t >= acts[k + 1][0] - 1e-6) k++; const [from, clip, speed = 0, side, up = 0.3] = acts[k], on = t >= from - 1e-6, a = side?.(t) ?? 0; v += (speed - v) * (1 - Math.exp(-6 * dt)); z += v * dt; C.x = 0; C.z = z; C.vz = C.wish = v; C.clip = on ? clip : ''; C.t = on ? t - from : 0; C.look.set(Math.sin(a) * 8, up, z + Math.cos(a) * 8);
    b.update(dt, C, t); h.step(m.rig, C.clip, C.t, dt, m.v.look.hair, !!m.v.look.keeper); w?.see(C.clip, C.t, i > -Math.round(hz / 2) ? dt : 0); each?.(t);
  }
}
const tiles: Tile[] = [], heads: (string | null)[] = [null, ...HAIRS], men = new Map<string, Man>(), get = (hair: string | null, f = 3, keeper = false) => { const k = `${hair ?? 'kel'}${keeper ? ', eldiven' : ''}${f === 3 ? '' : ', yüz ' + f}`; if (!men.has(k)) men.set(k, man(view(hair, f, keeper))); return [men.get(k)!, k] as const; };
console.log('\n1. BÜTÜN SAÇLAR VE KEL, OYUNCU VE KALECİ: kalkış, tutuş, iniş'); { const T = tally();
  for (const keeper of [false, true]) for (const hair of heads) { const [m, n] = get(hair, 3, keeper); for (const c of ['handshead', 'g_head', 'g_wipe', 'g_wipe_M']) play(m, [[0, c], [c === 'handshead' ? 3.2 : CLIPS[c].dur, '']], c === 'handshead' ? 4 : 2, T, n, 60, (t) => { if (!keeper && c === 'handshead' && Math.abs(t - 1) < 1e-6) tiles.push(...[0, 45, 90, 180].map((a) => shoot(m, a))); if (!keeper && c === 'g_wipe' && [0.5, 0.75, 0.95].some((x) => Math.abs(t - x) < 1e-6)) tiles.push(shoot(m, 20)); }); } judge(T); }
console.log('\n2. ON İKİ AYRI KAFA'); { const T = tally(); for (let f = 10; f < 22; f++) for (const hair of [heads[f % heads.length], null]) { const [m, n] = get(hair, f); play(m, [[0, 'handshead'], [1.6, 'g_wipe'], [3, '']], 3.4, T, n); } judge(T); }
console.log('\n3. YARIDA KESİLİR, BAŞKA HAREKETE YA DA KOŞUYA GEÇER'); { const T = tally();
  for (const [i, next] of ['', 'despair', 'handship', 'g_hips', 'g_open', 'g_wipe', 'g_head', 'pound', 'handshead'].entries()) for (const cut of [0.12, 0.2, 0.3, 0.45, 0.8, 1.7]) for (const first of ['handshead', 'g_head', 'g_wipe']) { if (cut > CLIPS[first].dur) continue; const [m, n] = get(heads[(i * 2 + 1) % heads.length]); play(m, [[0, first], [cut, next, next ? 0 : 6]], cut + 1.2, T, `${n} ${first} ${cut} s >`); } judge(T); }
console.log('\n4. BAŞ VE GÖVDE OYNARKEN: sağa sola, yukarı aşağı bakar, koşar'); { const T = tally();
  for (const hair of ['crop', 'afro', 'long', null]) for (const [i, up] of [0.1, 1.7, 5].entries()) { const [m, n] = get(hair); play(m, [[0, 'handshead', 0, (t) => Math.sin(t * 3 + i) * 1.3, up]], 3.5, T, n + ' bakınır'); for (const v of [1.4, 4, 7]) play(m, [[0, 'g_head', v, (t) => Math.sin(t * 4 + i) * 1.3, up], [1.65, '', v]], 2.2, T, `${n} ${v} m/s`); play(m, [[0, 'g_wipe', 1.4, () => i - 1, up], [1.4, '', 1.4]], 2, T, n + ' yürür'); } judge(T); }
console.log('\n5. EKRAN HIZI'); { const T = tally(), [m, n] = get('crop'), at: V[][] = []; for (const hz of [30, 60, 144]) { const L: V[] = []; play(m, [[0, 'handshead'], [2, '']], 2.6, T, `${n} ${hz} Hz`, hz, (t) => { for (const x of [0.5, 1, 1.5]) if (Math.abs(t - x) < 1e-6) L.push(m.look(1).on); }); at.push(L); } judge(T); const d = Math.max(...at.flatMap((L) => L.map((p, i) => p.distanceTo(at[1][i])))); ok('30, 60 ve 144 Hz ekranda el aynı yerde', at.every((L) => L.length === 3) && d < 0.001, mm(d)); }
console.log('\n6. ÖTEKİ HAYAL KIRIKLIKLARI: el başa hiç gitmez'); { const T = tally(); for (const c of ['despair', 'handship', 'pound', 'g_hips', 'g_open', 'g_protest', 'p_sorry']) for (const [hair, keeper] of [['crop', false], ['afro', false], ['long', false], ['quiff', true]] as [string, boolean][]) { const [m, n] = get(hair, 3, keeper); play(m, [[0, c], [CLIPS[c].dur, '']], CLIPS[c].dur + 0.6, T, n); } ok('ne deriye ne saça girer', T.skin.v > 0 && T.hair.v > 0 && T.fore.v > 0, `el ${T.hair.text()}, ön kol ${T.fore.text()}`); }

// ------------------------------------------------------------------ 2. in the match: the goals of the bots, told as in the game, and kicks from the mark
const { Actors } = await import('../src/game/actors.ts'), { GREAT, openers, Party, sighs, weight } = await import('../src/game/highlight.ts'), { Sim } = await import('../src/game/sim.ts'), { STYLES } = await import('../src/game/styles.ts'), { BTNS, newInput } = await import('../src/game/types.ts');
const MATCHES = Number(process.argv[2]) || 6, CAM = new THREE.PerspectiveCamera(), BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'), idle = newInput(), hyp = Math.hypot; type S = InstanceType<typeof Sim>; type A = InstanceType<typeof Actors>; type Pl = S['ps'][number];
const bones = new Map<object, Man>(), bone = (A: A, id: number) => { const v = A.a[id].view; if (!bones.has(v)) bones.set(v, man(v)); return bones.get(v)!; };
/** everybody whose hands go to his head, from then on until a second after it, whatever happens in the match meanwhile. Only a cut of the game ends it: then it takes a new one */
function follow(A: A, T: Tally, count: Record<string, number>) {
  const L = new Map<number, { w: Watch; last: number; clip: string }>(); return (ps: S['ps'], t: number, dt: number, tag: string) => {
    for (const p of ps) {
      const [c, u] = drawn.get(A.a[p.id]) ?? ['', 0], name = c.replace('_M', ''), hot = !!LIES[name] && A.a[p.id].view.root.visible, e = L.get(p.id); if (!hot && (!e || t - e.last > 1)) { L.delete(p.id); continue; }
      const o = e ?? { w: new Watch(bone(A, p.id), T, `${tag}, ${p.id} ${A.a[p.id].view.look.hair ?? 'kel'}`), last: t, clip: '' }; L.set(p.id, o); if (hot) { o.last = t; if (o.clip !== c) count[name] = (count[name] ?? 0) + 1; } o.clip = c; o.w.see(c, u, e ? dt : 0);    }
  };
}
/** what each body was told in this picture: clip and seconds into it */
const drawn = new Map<object, [string, number]>();
/** the same once more from the replay */
function replay(A: A, T: Tally, tag: string, ids: number[], seconds: number) { for (let back = seconds; back > 0; back -= 0.05) { A.play(back, CAM, 900); for (const id of ids) { const m = bone(A, id); m.pose(); for (const s of [0, 1]) { const L = m.look(s); T.skin.add(L.skin, `${tag}, ${id}`); T.hair.add(L.hair, `${tag}, ${id}`); T.held++; } } } }
const game = (seed: number, foe: number) => { const s = new Sim({ half: 80, difficulty: 0.76, seed, human: true, style: STYLES[foe] }, [0.86, 0.78]), a = new Actors(s, TEAMS[0], TEAMS[1 + (seed % 3)]), I = newInput(), g = (W.__game = { S: s, ctl: {} as { bot?: (I: any) => void } }); (0, eval)(BOT); drawn.clear(); for (const b of a.a) { const u = b.update.bind(b); b.update = (dt, C, t) => { drawn.set(b, [C.hit ? '' : C.clip, C.t]); u(dt, C, t); }; } return { s, a, step: () => { g.ctl.bot!(I); s.step(DT, s.phase === 'half' || s.phase === 'full' ? idle : I); for (const k of BTNS) I[k].pressed = I[k].released = false; } }; };
/** app.ts by the clock, s. BREAK, END = from the whistle until the wipe has hidden everybody, with the button of the break pressed at once (half, full). Whoever has missed no longer than SINCE before the ball went out shows it WAIT after that, and nobody goes on FOR so long, but not twice within AGAIN (react) */
const BREAK = 1.7 + 0.39, END = 1.5 + 0.39, SAD = { SINCE: 3.4, WAIT: 0.45, FOR: 1.8, AGAIN: 20 };
/** Has this step put everybody in his place for a restart? app.ts hides that behind a blink and all bodies begin afresh. Only before a throw-in nothing hides it: they walk there, and their hands go on */
const put = (s: S, a: A) => { if (!s.events.some((e) => e.e === 'phase' && e.p === 'setpiece')) return false; if (s.set?.kind !== 'throwin') return true; a.ease(); return false; };
/** the final whistle: what full() of app.ts has everybody do from where he stands */
const ended = (s: S) => { if (!s.events.some((e) => e.e === 'phase' && e.p === 'full')) return; const won = s.winner; for (const p of s.ps) if (!p.off) { s.resetTo(p); Object.assign(p, { state: 'emote', t: 0, clip: won < 0 ? ['handship', 'g_clap', 'g_open'][p.id % 3] : p.team === won ? ['fistpump', 'roar', 'clapup', 'backflip'][p.id % 4] : ['handship', 'handshead', 'despair'][p.id % 3] }); } };
console.log('\n7. SAHADAN: botların maçlarında yenen goller'); { const T = tally(), RT = tally(), count: Record<string, number> = {}, cuts: Record<string, number> = {}; let goals = 0, caught = 0, leaps = 0;
  for (let g = 0; g < MATCHES; g++) {
    dice = new Rng(4100 + g); const { s, a, step } = game(910 + g * 7, 1 + (g % 4)); s.setPhase('kickoff'); s.events.length = 0; let now = 0, shown = -SAD.AGAIN, told: ReturnType<typeof sighs> = [], missed: { p: Pl; t: number } | null = null, sad: { p: Pl; t: number } | null = null, see = follow(a, T, count);
    const show = (tag: string) => { a.update(DT, 1, CAM, now, 900); see(s.ps, now, DT, `${tag}, ${now.toFixed(0)} s`); now += DT; }, afresh = (why: string) => { cuts[why] = (cuts[why] ?? 0) + 1; if (s.ps.some((p) => LIES[(drawn.get(a.a[p.id])?.[0] ?? '').replace('_M', '')])) caught++; a.sync(true); see = follow(a, T, count); };
    for (let i = 0; i < 60 * 400 && !(s.phase === 'full' && s.phaseT >= END) && !s.so; i++) {
      if (sad && s.phase === 'dead' && sad.t < SAD.FOR) { s.phaseT = 0; const t = sad.t; sad.t += DT; if (t < SAD.WAIT && sad.t >= SAD.WAIT && !sad.p.off) { s.resetTo(sad.p); Object.assign(sad.p, { state: 'emote', clip: 'handshead', t: 0.12 }); } } else if (sad) { if (s.phase === 'dead') s.phaseT = 1.05; sad = null; }
      const shot = !!s.ball.shot, from = s.ps.map((p) => [p.x, p.z]); a.prev(); step(); const e = s.events.find((e) => e.e === 'goal'), set = s.events.find((e) => e.e === 'set'), placed = put(s, a); if (placed) afresh('duran top'); else if (s.ps.some((p, i) => hyp(p.x - from[i][0], p.z - from[i][1]) > 3)) leaps++; ended(s); s.events.length = 0;
      if (shot && !s.ball.shot && !e && s.lastShot) { told = sighs(s, s.lastShot.by, 'miss').map((g) => ({ ...g, t: g.t + now })); missed = { p: s.lastShot.by, t: now }; }      // a chance that has come to nothing: app.ts tells them the same
      if (set?.e === 'set' && (set.kind === 'corner' || set.kind === 'goalkick') && missed && now - missed.t < SAD.SINCE && now - shown > SAD.AGAIN) { sad = { p: missed.p, t: 0 }; shown = now; } for (const g of told) if (now >= g.t && now < g.t + DT) a.tell(g.p.id, g.clip);
      if (e?.e === 'goal') {
        const near = s.mates(e.team).filter((p) => p.idx && !p.off).sort((p, q) => hyp(p.x - s.ball.x, p.z - s.ball.z) - hyp(q.x - s.ball.x, q.z - s.ball.z)), h = e.own ? near[0] : e.by, big = weight(e, s, 0) >= GREAT, mood = (['lead', 'level', 'hurry', 'more', 'solace'] as const)[goals % 5];
        a.party = new Party(s, h, e.team, Math.sign(s.ball.x), s.rng.pick(openers(mood, big, h.idx >= 9)), '', { pal: goals % 2 ? near.find((p) => p !== h)! : null, mood, unlucky: e.own ? e.by : null }); a.clearRecord();
        for (let t = 0; t < 6; t += DT) { show(`gol ${goals + 1}`); a.record(); a.prev(); (a.party as InstanceType<typeof Party>).step(DT); s.step(DT, idle); s.events.length = 0; }
        if (goals++ % 4 === 0) replay(a, RT, `gol ${goals}`, s.ps.filter((p) => p.team !== e.team && !p.off).map((p) => p.id), 6); a.party = null; told = []; missed = sad = null; s.afterGoal((1 - e.team) as 0 | 1); s.events.length = 0; afresh('gol'); continue;
      }
      show(`maç ${g + 1}`); if (s.phase === 'half' && s.phaseT >= BREAK) { if (s.next === 'shootout') break; s.nextHalf(); s.events.length = 0; afresh('devre'); }
    }
    bones.clear();
  }
  console.log(`  ${goals} gol, ${MATCHES} maç; ` + Object.entries(count).map(([k, n]) => `${n} ${k}`).join(', ') + `\n  oyunun kendi kesikleri: ${Object.entries(cuts).map(([k, n]) => `${n} ${k}`).join(', ')}; ${caught} tanesinde eller baştaydı`); judge(T); ok('kesik olmadan kimse yer değiştirmez', leaps === 0, `${leaps} kez`); ok('üç hareket de görüldü', Object.keys(LIES).every((k) => count[k] > 0), ''); ok('tekrarda da başın içine girmez', RT.held > 0 && RT.skin.v > SKIN && RT.hair.v > HAIR, `deri ${RT.skin.text()}, saç ${RT.hair.text()}`); }
console.log('\n8. PENALTI ATIŞLARI: kaçıran'); { const T = tally(), count: Record<string, number> = {}; let cuts = 0;
  for (let g = 0; g < 4; g++) {
    dice = new Rng(60 + g); const { s, a, step } = game(301 + g * 13, 1 + g); s.score = [3, 3]; s.period = 2; s.time = s.len; s.phase = 'half'; s.next = 'shootout'; s.nextHalf(); s.events.length = 0; a.sync(true); let see = follow(a, T, count);
    for (let i = 0; i < 60 * 150 && !(s.phase === 'full' && s.phaseT >= END); i++) { a.prev(); step(); if (put(s, a)) { cuts++; a.sync(true); see = follow(a, T, count); } ended(s); s.events.length = 0; a.update(DT, 1, CAM, i * DT, 900); see(s.ps, i * DT, DT, `seri ${g + 1}, atış ${s.so!.kicks[0].length + s.so!.kicks[1].length}`); }
    bones.clear();
  }
  console.log(`  ${count.handshead ?? 0} kez eller başa, atıştan atışa ${cuts} kesik`); judge(T); }

save('eller', tiles, 7); console.log(bad ? `\n${bad} HATA` : '\nhepsi tamam'); process.exit(bad ? 1 : 0);
