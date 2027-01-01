// node --experimental-transform-types tools/handfit.ts - does the hand of art/body.py still fit what the game does with it? Run it after a change of hands, heads or hair
// 1. The skin of thumb and fingers hangs on the right small bones (fingers.ts), bare and in a glove. 2. His hands lie on every single hair and on a bald head (headhold.ts), measured on the real skin: griefhands.ts names only the worst of
// all pictures, this says for each hair and each hand how far its nearest point is off and how deep it goes. Same limits as there
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), W = globalThis as any, V3 = THREE.Vector3, DT = 1 / 60, H = Math.SQRT1_2, SD = [1, -1], SIDES = ['L', 'R'], dice = new Rng(5); Math.random = () => dice.next();
registerHooks({ load(url, ctx, next) {
  if (url.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' }; if (/\/src\/.*\.json$/.test(url)) return { format: 'module', shortCircuit: true, source: 'export default ' + readFileSync(fileURLToPath(url), 'utf8') };
  if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx); return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
} });
const pen: any = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 1 }) : /Gradient$|Pattern$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
W.window = W; W.document = { createElement: () => ({ width: 1, height: 1, getContext: () => pen }) }; THREE.TextureLoader.prototype.loadAsync = (async () => new THREE.Texture()) as any;
W.fetch = async (u: string) => { const b = readFileSync(ROOT + 'public' + u); return { json: async () => JSON.parse(b.toString()), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
const { HAIRS, loadPlayers, PlayerView } = await import('../src/player/view.ts'), { TEAMS } = await import('../src/player/kit.ts'), { Body, newCue } = await import('../src/player/body.ts'), { CLIPS } = await import('../src/player/clips.ts'), { Headhold } = await import('../src/player/headhold.ts'); await loadPlayers();

let bad = 0; const ok = (name: string, good: boolean, note: string) => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(56)} ${note}`); }, mm = (x: number) => (x * 1000).toFixed(1);
const view = (hair: string | null, keeper: boolean) => new PlayerView(TEAMS[0].kit, { face: [0.2, -0.3, 0.1, -0.1], skin: 0, hair, hairColor: '#222222', beard: 0, fade: 0.9, boots: '#222222', height: 1, bulk: 1, num: 9, name: '', keeper }); type View = ReturnType<typeof view>;

/** the skin of both hands of a man as he is drawn now: which points they are, and where each of them rests, seen from its wrist: along the hand, out of its palm, towards its thumb */
function hands(v: View) {
  const { position: P, skinIndex: I, skinWeight: Wt } = v.mesh.geometry.attributes, first = v.rig.list.length;
  return SIDES.map((name, s) => {
    const h = v.rig.idx['hand' + name], J = v.rig.defs[h].j, small = first + s * 5, all: { i: number; at: THREE.Vector3; /** shares of the hand with its small bones, and of the two in the thumb */ own: number; thumb: number }[] = [];
    for (let i = 0; i < P.count; i++) {
      let own = 0, thumb = 0; for (let j = 0; j < 4; j++) { const b = I.getComponent(i, j), w = Wt.getComponent(i, j); if (b === h || (b >= small && b < small + 5)) own += w; if (b === small + 3 || b === small + 4) thumb += w; }
      if (own > 0.6) { const x = SD[s] * (P.getX(i) - J[0]), y = P.getY(i) - J[1]; all.push({ i, at: new V3(H * (x - y), -H * (x + y), P.getZ(i) - J[2]), own, thumb }); }
    } return all;
  });
}

console.log('\n1. DERİ DOĞRU KEMİKTE');
{
  // the thumb stands free of the hand from 60 mm on and there it lies wholly beyond 50 mm. It ends at 98 mm: what is further out belongs to the four fingers (T and FINGERS in art/body.py)
  let least = 1, most = 0, seen = 0, where = ''; for (const keeper of [false, true]) { const v = view(null, keeper); for (const lod of [0, 1] as const) { v.setLod(lod); for (const { at, thumb } of hands(v).flat()) {
    if (at.x > 0.060 && at.x < 0.098 && at.z > 0.050) { seen++; if (thumb < least) { least = thumb; where = `${keeper ? 'eldiven' : 'oyuncu'} lod${lod}, ${[at.x, at.y, at.z].map(mm).join(' ')} mm`; } } else if (at.x > 0.104) most = Math.max(most, thumb);
  } } }
  ok('başparmağın derisi çepeçevre onun kemiklerinde', seen > 100 && least > 0.9, `en az %${(least * 100).toFixed(0)}  (${where}), ${seen} nokta`); ok('parmak uçlarını başparmak çekmez', most < 0.02, `en çok %${(most * 100).toFixed(1)}`);
}

// ------------------------------------------------------------------ how far out his head goes, seen from the middle of his skull: the skin alone, and with his hair. As in griefhands.ts
const MID = new V3(0, 0.115, -0.01), CELL = Math.PI / 90, ROWS = 90, COLS = 180;
const cell = (d: THREE.Vector3) => { const l = d.length() || 1; return Math.min(ROWS - 1, Math.floor(Math.acos(d.y / l) / CELL)) * COLS + (Math.floor((Math.atan2(d.x, d.z) + Math.PI * 2) / CELL) % COLS); };
function dome(v: View) {
  const T = [new V3(), new V3(), new V3()], p = new V3(), J = v.rig.defs[v.rig.idx.head].j, h = v.rig.idx.head, S = v.rig.bones.by.head.scale;
  const add = (R: Float32Array, g: THREE.BufferGeometry, off: number[], hair: boolean) => {
    const { position: P, skinIndex: I, skinWeight: Wt } = g.attributes, ix = g.index!.array, on = (i: number) => { if (hair) return true; let w = 0; for (let k = 0; k < 4; k++) if (I.getComponent(i, k) === h) w += Wt.getComponent(i, k); return w > 0.9; };
    for (let t = 0; t < ix.length; t += 3) {
      if (![0, 1, 2].every((k) => on(ix[t + k]))) continue; T.forEach((q, k) => { const i = ix[t + k]; q.set(P.getX(i) - off[0], P.getY(i) - off[1], P.getZ(i) - off[2]).sub(MID).multiply(S); }); const [a, b, c] = T, n = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / 0.0015));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { p.copy(a).multiplyScalar((n - i - j) / n).addScaledVector(b, i / n).addScaledVector(c, j / n); const q = cell(p); R[q] = Math.max(R[q], p.length()); }
    } return R;
  };
  const skin = add(new Float32Array(ROWS * COLS), v.mesh.geometry, J, false); return { skin, all: v.hair ? add(skin.slice(), v.hair.geometry, [0, 0, 0], true) : skin };
}

/** when the hands of a clip have to lie on his head, s, and which ones: as in griefhands.ts */
const LIES: Record<string, { from: number; to: number; arms: number[] }> = { handshead: { from: 0.55, to: 2, arms: [0, 1] }, g_head: { from: 0.5, to: 1.14, arms: [0, 1] }, g_wipe: { from: 0.55, to: 1, arms: [1] }, g_wipe_M: { from: 0.55, to: 1, arms: [0] } };
const TOUCH = 0.004, SKIN = -0.002, HAIR = -0.006;
console.log('\n2. EL BAŞIN ÜSTÜNDE, HER SAÇTA AYRI, mm\n  baş                    tutarken en uzak: şakakta sol, sağ   alında sol, sağ     bütün harekette en derin: saça, deriye');
{
  const far: string[] = [], deep: string[] = []; for (const keeper of [false, true]) for (const hair of [null, ...HAIRS]) {
    const v = view(hair, keeper); v.setLod(0); const R = dome(v), rig = v.rig, part = hands(v), { position: P, skinIndex: I, skinWeight: Wt } = v.mesh.geometry.attributes, bones = v.mesh.skeleton.bones, inv = v.mesh.skeleton.boneInverses, M = bones.map(() => new THREE.Matrix4()), S = rig.bones.by.head.scale, head = rig.idx.head, o = new V3(), t = new V3(), q = new THREE.Quaternion();
    /** the farthest that its nearest point ever is while a hand has to lie there: [temple, brow][left, right], and the deepest point of all */
    const off = [[-1, -1], [-1, -1]]; let inHair = 9, inSkin = 9;
    for (const [clip, { from, to, arms }] of Object.entries(LIES)) {
      const b = new Body(v), h = new Headhold(), C = newCue(), ends = Math.min(CLIPS[clip].dur, 2.2);
      for (let i = -30; i * DT < ends + 0.6; i++) {
        const now = i * DT; C.clip = now >= 0 && now < ends ? clip : ''; C.t = C.clip ? now : 0; C.look.set(0, 0.3, 8); b.update(DT, C, now); h.step(rig, C.clip, C.t, DT, hair, keeper); if (now < 0) continue;
        rig.bones.root.parent?.matrixWorld.identity(); rig.bones.root.updateMatrixWorld(true); bones.forEach((x, n) => M[n].multiplyMatrices(x.matrixWorld, inv[n]));
        for (const s of [0, 1]) {
          let near = 9; for (const { i: n } of part[s]) {
            o.set(0, 0, 0); for (let j = 0; j < 4; j++) { const w = Wt.getComponent(n, j); if (w) o.addScaledVector(t.set(P.getX(n), P.getY(n), P.getZ(n)).applyMatrix4(M[I.getComponent(n, j)]), w); }
            o.sub(rig.wp[head]).applyQuaternion(q.copy(rig.wq[head]).invert()).sub(t.copy(MID).multiply(S)); const l = o.length(), k = cell(o); near = Math.min(near, l - R.all[k]); inSkin = Math.min(inSkin, l - R.skin[k]);
          }
          inHair = Math.min(inHair, near); if (C.clip && now >= from - 1e-6 && now <= to + 1e-6 && arms.includes(s)) { const L = off[arms.length > 1 ? 0 : 1]; L[s] = Math.max(L[s], near); }
        }
      }
    }
    const name = `${hair ?? 'kel'}${keeper ? ', eldiven' : ''}`, col = (x: number) => mm(x).padStart(7); if (Math.max(...off.flat()) >= TOUCH) far.push(name); if (inSkin <= SKIN || inHair <= HAIR) deep.push(name);
    console.log(`  ${name.padEnd(50)}${col(off[0][0])}${col(off[0][1])}${''.padEnd(6)}${col(off[1][0])}${col(off[1][1])}${''.padEnd(24)}${col(inHair)}${col(inSkin)}`);
  }
  ok('tutarken her el başa değer', !far.length, far.join(', ') || `hepsi ${mm(TOUCH)} mm içinde`); ok('hiçbir el başa girmez', !deep.length, deep.join(', ') || `deri ${mm(SKIN)}, saç ${mm(HAIR)} mm sınırının üstünde`);
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi tamam'); process.exit(bad ? 1 : 0);
