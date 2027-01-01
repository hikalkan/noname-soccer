// node --experimental-transform-types tools/refkit.ts [folder of an older copy of the game] - the shirt of the referees: no hard edge of colour under the arm, where the picture of his front meets the one of his back; plain from afar; V, pockets
// and badge where they belong; his hand draws the card out of that very pocket; no number; and no club wears any of it. With an older copy every shirt of every club is compared to it, line by line
// kit.ts paints the real shirts, view.ts and cloth.ts say which point of the cloth sees which point of the picture, the mesh is the exported one. "pençe" = the shirt he wore before, to show that the measure sees the fault
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { compile } from './glsl.ts';
import type { Kit } from '../src/player/kit.ts';

let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); }, n0 = (a: number[]) => a.map((x) => x.toFixed(0)).join(', '), pct = (a: number[]) => a.map((x) => `yüzde ${(x * 100).toFixed(1)}`).join(', '), cm = (x: number) => `${(x * 100).toFixed(1)} cm`;
const ROOT = fileURLToPath(new URL('..', import.meta.url)), G = globalThis as any, V3 = THREE.Vector3, most = (a: number[]) => a.reduce((m, x) => Math.max(m, x), 0), share = <T>(a: T[], f: (x: T) => boolean) => a.filter(f).length / Math.max(1, a.length);

// ------------------------------------------------------------------ a canvas that fills shapes, texel by texel, and one that only writes down what it is told
const hue = (s: string): number[] => (s[0] !== '#' ? (s.match(/[\d.]+/g) ?? []).map(Number) : s.length < 5 ? [...s.slice(1)].map((c) => parseInt(c + c, 16)) : [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)));
const letters: string[] = []; let broken = 0;
class Paper {
  width = 1; height = 1; ink = new Float32Array(0); private pen: any = null;
  getContext() {
    if (this.pen) return this.pen;
    const W = this.width, H = this.height, d = (this.ink = new Float32Array(W * H * 3)), kept: any[][] = []; let ox = 0, oy = 0, lo = 0, hi = W, path: number[][] = [];
    /** how much of a texel is covered is exact along its row; the row itself is looked at in its middle */
    const paint = (s: number[][]) => {
      if (s.flat().some((v) => !Number.isFinite(v))) { broken++; return; } const c = hue(own.fillStyle), alpha = (c[3] ?? 1) * own.globalAlpha, tall = s.map((p) => p[1]), end = Math.min(H - 1, Math.floor(Math.max(...tall) - 0.5));
      for (let y = Math.max(0, Math.ceil(Math.min(...tall) - 0.5)); y <= end; y++) {
        const cuts: number[] = []; s.forEach(([x0, y0], i) => { const [x1, y1] = s[(i + 1) % s.length]; if (y0 > y + 0.5 !== y1 > y + 0.5) cuts.push(x0 + ((x1 - x0) * (y + 0.5 - y0)) / (y1 - y0)); }); cuts.sort((p, q) => p - q);
        for (let i = 0; i + 1 < cuts.length; i += 2) { const from = Math.max(lo, cuts[i]), to = Math.min(hi, cuts[i + 1]); for (let x = Math.floor(from); x < to; x++) { const k = (Math.min(x + 1, to) - Math.max(x, from)) * alpha, o = (y * W + x) * 3; for (let j = 0; j < 3; j++) d[o + j] += (c[j] - d[o + j]) * k; } }
      }
    };
    const point = (x: number, y: number) => { path.push([x + ox, y + oy]); }, box = (x: number, y: number, w: number, h: number) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([a, b]) => [a + ox, b + oy]), write = (s: string) => { if (s) letters.push(s); };
    const own: any = {
      fillStyle: '#000', globalAlpha: 1, measureText: () => ({ width: 1 }), fillText: write, strokeText: write, save: () => { kept.push([ox, oy, lo, hi, own.fillStyle, own.globalAlpha]); }, restore: () => { [ox, oy, lo, hi, own.fillStyle, own.globalAlpha] = kept.pop()!; }, translate: (x: number, y: number) => { ox += x; oy += y; },
      beginPath: () => { path = []; }, moveTo: point, lineTo: point, rect: (x: number, y: number, w: number, h: number) => { path = box(x, y, w, h); }, clip: () => { const x = path.map((p) => p[0]); lo = Math.max(lo, Math.min(...x)); hi = Math.min(hi, Math.max(...x)); }, fill: () => paint(path), fillRect: (x: number, y: number, w: number, h: number) => paint(box(x, y, w, h)),
    };
    return (this.pen = new Proxy(own, { get: (t, k) => t[k] ?? (() => {}) }));      // strokes are not drawn: the shirt of a referee has none
  }
}
const told: string[] = []; let writes = false;
const recorder = new Proxy({}, { get: (_, k) => (...a: unknown[]) => { told.push(`${String(k)}(${a.join()})`); return { width: 1, addColorStop: (...s: unknown[]) => { told.push(`stop(${s.join()})`); } }; }, set: (_, k, v) => { told.push(`${String(k)}=${v}`); return true; } });

// ------------------------------------------------------------------ the game, with just enough of a browser around it
registerHooks({
  resolve: (name, from, next) => (name.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : next(name, name === 'three' ? { ...from, parentURL: import.meta.url } : from)),      // an older copy may have no node_modules of its own
  load(url, ctx, next) {
    if (/\/src\/.*\.json$/.test(url)) return { format: 'module', shortCircuit: true, source: 'export default ' + readFileSync(fileURLToPath(url), 'utf8') }; if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx);
    return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
  },
});
G.window = G; G.document = { createElement: () => (writes ? { width: 1, height: 1, getContext: () => recorder } : new Paper()) }; THREE.TextureLoader.prototype.loadAsync = (async () => new THREE.Texture()) as any;
G.fetch = async (u: string) => { const b = readFileSync(ROOT + 'public' + u); return { json: async () => JSON.parse(b.toString()), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
const { numberTexture, shirtTexture, TEAMS } = await import('../src/player/kit.ts'), { apart, CLASH, light, neutral, REFS } = await import('../src/player/wardrobe.ts'), { POCKET, SIGN } = await import('../src/player/refshirt.ts'), { loadPlayers, PlayerView } = await import('../src/player/view.ts'), { CLIPS, sampleClip } = await import('../src/player/clips.ts'), { newPose } = await import('../src/player/pose.ts'), { CARD, hold } = await import('../src/player/card.ts'); await loadPlayers();

const NAMES = ['sarı', 'siyah', 'mavi'], CLAW: Kit = { ...REFS[0], shirt2: REFS[0].accent, pattern: 'claw' }, picture = (k: Kit) => shirtTexture(k).image as unknown as Paper, PICS = REFS.map(picture), OLD = picture(CLAW);
/** what a picture shows there, 0..255, between its texels */
const read = (cv: Paper, u: number, v: number) => { const x = u * cv.width - 0.5, y = v * cv.height - 0.5, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, at = (a: number, b: number, c: number) => cv.ink[(Math.min(cv.height - 1, Math.max(0, b)) * cv.width + Math.min(cv.width - 1, Math.max(0, a))) * 3 + c]; return [0, 1, 2].map((c) => (at(i, j, c) * (1 - f) + at(i + 1, j, c) * f) * (1 - g) + (at(i, j + 1, c) * (1 - f) + at(i + 1, j + 1, c) * f) * g); };
/** a place on the picture of his front or his back, m */
const spot = (cv: Paper, x: number, y: number, back = 0) => read(cv, ((x + 0.45) / 0.9 + back) / 2, 1 - (y - 0.84) / 0.72), off = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]));

// which point of the picture a point of the cloth gets, in the very words of the shaders
const words = (file: string, what: RegExp) => { const m = what.exec(readFileSync(`${ROOT}src/player/${file}`, 'utf8')); if (!m) throw new Error(`${file}: ${what} yok`); return m[0]; };
const MAP = compile(`uniform vec3 p, vRestN;\n${words('cloth.ts', /float collar\(vec3 p\) \{.*\}/)}\nvoid main() { ${words('view.ts', /float back = step\(.*?;/)} ${words('view.ts', /vec2 kuv = .*?;/)} gl_FragColor = vec4(kat, back, collar(p)); }`);
const place = (p: THREE.Vector3, nz: number) => { MAP.set('p', p.toArray()); MAP.set('vRestN', [0, 0, nz]); MAP.run(); const [u, v, back, band] = MAP.get('gl_FragColor') as number[]; return { u, v, back, band }; };

console.log('\n1. KOLTUK ALTI: önün ve arkanın resmi nerede birleşir, orada ne görünür');
const him = new PlayerView(REFS[0], { skin: 1, hair: null, hairColor: '#222222', beard: 0, fade: 0.9, boots: '#10131a', height: 1, bulk: 1, num: 0, name: '' });
{
  /** m from the middle of an armpit in the resting body, and along the arm: the cuff begins at .1745 */
  const pit = (p: THREE.Vector3) => Math.hypot(Math.abs(p.x) - 0.205, p.y - 1.33), along = (p: THREE.Vector3) => (Math.abs(p.x) - 0.187 - p.y + 1.438) * Math.SQRT1_2;
  /** the shader paints collar and cuffs over the picture, and nobody looks into the neck of the shirt while there is one in it */
  const covered = (p: THREE.Vector3) => (Math.abs(p.x) > 0.24 && along(p) > 0.172) || (p.y > 1.37 && Math.hypot(p.x, p.z + 0.02) < 0.085) || place(p, 1).band < 0.004;
  for (const [l, name] of [[0, 'yakın'], [1, 'uzak']] as const) {
    him.setLod(l); const g = him.mesh.geometry, { position: P, normal: N, region: R } = g.attributes, ix = g.index!.array, side = (i: number) => N.getZ(i) + P.getZ(i) * 3, edge: THREE.Vector3[] = [], near: { p: THREE.Vector3; nz: number }[] = [];
    for (let t = 0; t < ix.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = ix[t + e], b = ix[t + ((e + 1) % 3)], [s, q] = [side(a), side(b)]; if (a > b || R.getX(a) !== 1 || R.getX(b) !== 1 || s > 0 === q > 0) continue;
      const p = new V3().fromBufferAttribute(P, a).lerp(new V3().fromBufferAttribute(P, b), s / (s - q)); if (!covered(p)) edge.push(p);
    }
    for (let i = 0; i < P.count; i++) { if (R.getX(i) !== 1) continue; const p = new V3().fromBufferAttribute(P, i); if (pit(p) < 0.055 && !covered(p)) near.push({ p, nz: N.getZ(i) }); }
    /** how far the two pictures are apart along that edge, 0..441 */
    const step = (cv: Paper, L = edge) => L.map((p) => { const [f, b] = [place(p, 9), place(p, -9)]; return off(read(cv, f.u, f.v), read(cv, b.u, b.v)); }), under = edge.filter((p) => pit(p) < 0.055), now = PICS.map((cv) => most(step(cv))), was = step(OLD, under);
    check(`${name}: kenar bulundu, koltuk altından da geçer`, edge.length > (l ? 30 : 80) && under.length > (l ? 1 : 6) && place(new V3(), 9).back === 0 && place(new V3(), -9).back === 1, `${edge.length} yerde, ${under.length} tanesi koltuk altında`);
    check(`${name}: hiçbir yerinde renk kesilmez`, now.every((x) => x < 12), `en çok ${n0(now)} (${NAMES.join(', ')}); pençede koltuk altında ${n0([most(was)])}`); check('  ölçü eski kesiği görür', most(was) > 250);
    const plain = (cv: Paper, k: Kit) => near.map(({ p, nz }) => { const q = place(p, nz); return off(read(cv, q.u, q.v), hue(k.shirt)); }), dirt = PICS.map((cv, i) => most(plain(cv, REFS[i]))), black = share(plain(OLD, CLAW), (x) => x > 120);
    check(`${name}: koltuk altında yalnız formanın kendi rengi var`, near.length > (l ? 3 : 10) && dirt.every((x) => x < 26), `${near.length} noktada en çok ${n0(dirt)}; pençede noktaların ${pct([black])} kadarı siyahtı`); check('  bunu da görür', black > 0.05);
  }
  him.setLod(0);
}

console.log('\n2. UZAKTAN: sade, seçilen renginde');
{
  /** a part of both sides of the picture, every third texel */
  const field = (cv: Paper, wide: number, low: number, high: number) => { const L: number[][] = []; for (const back of [0, 1]) for (let y = low; y < high; y += 0.0026) for (let x = -wide; x < wide; x += 0.0026) L.push(spot(cv, x, y, back)); return L; };
  const busy = (cv: Paper, k: Kit) => share(field(cv, 0.16, 0.9, 1.4), (c) => off(c, hue(k.shirt)) > 60), now = PICS.map((cv, i) => busy(cv, REFS[i])), was = busy(OLD, CLAW); check('gövde düz kumaş, desen değil', now.every((x) => x < 0.06) && was > 0.15, `başka renkte ${pct(now)}; pençede ${pct([was])}`);
  const shift = PICS.map((cv, i) => { const L = field(cv, 0.17, 0.88, 1.5); return off([0, 1, 2].map((c) => L.reduce((s, x) => s + x[c], 0) / L.length), hue(REFS[i].shirt)); }); check('uzaktan görünen renk neutral() ile seçilen renktir', shift.every((x) => x < 30), `kayma ${n0(shift)}, iki takım arası sınır ${CLASH}`);
  check('yaka, kol ağzı ve cep ağzı formadan ayrılır', REFS.every((k) => apart(k.accent, k.shirt) >= CLASH), n0(REFS.map((k) => apart(k.accent, k.shirt)))); check('renkler ve sırası değişmedi', REFS.map((k) => k.shirt).join() === '#e9ff3a,#16191f,#5cc8ff');
}

console.log('\n3. PARÇALAR VE KART CEBİ');
{
  const is = (cv: Paper, x: number, y: number, c: string, within = 30, back = 0) => off(spot(cv, x, y, back), hue(c)) < within, all = (f: (cv: Paper, k: Kit) => boolean) => PICS.every((cv, i) => f(cv, REFS[i])), MID = (POCKET.IN + POCKET.OUT) / 2, WELT = POCKET.TOP - 0.0015;
  check('kısa V yaka üç formada da koyu, ortasında açık renk fermuar', all((cv, k) => !light(k.shirt2) && [1, -1].every((s) => is(cv, s * 0.009, 1.47, k.shirt2)) && Array.from({ length: 12 }, (_, i) => spot(cv, 0, 1.435 + i * 0.0009)[1]).some((v) => v > 110)) && all((cv, k) => is(cv, 0, 1.39, k.shirt)));
  check('iki göğüs cebi, ağızları koyu ya da açık şeritle belli', all((cv, k) => [1, -1].every((s) => is(cv, s * MID, WELT, k.accent) && !is(cv, s * (POCKET.IN + 0.0003), 1.29, k.shirt)))); check('rozet yalnız sol cepte ve cebin içinde', all((cv, k) => is(cv, SIGN.X, SIGN.Y, '#ffc53d') && is(cv, -SIGN.X, SIGN.Y, k.shirt, 45)) && SIGN.X - SIGN.R > POCKET.IN && SIGN.X + SIGN.R < POCKET.OUT && SIGN.Y - SIGN.R > POCKET.LOW && SIGN.Y + SIGN.R < POCKET.TOP);
  check('sırtta bunların hiçbiri yok', all((cv, k) => [[MID, WELT], [-MID, WELT], [SIGN.X, SIGN.Y], [0.009, 1.41]].every(([x, y]) => is(cv, x, y, k.shirt, 45, 1)))); check('bozuk sayı çizilmez', !broken);
  // the card lies in his hand while the hand is in the pocket: seen from his breast, as if it had never moved
  const { by, root } = him.rig.bones, card = new THREE.Object3D(), J = new V3(...him.rig.defs[him.rig.idx.chest].j), { position: P, region: R } = him.mesh.geometry.attributes; hold(card, by.handR);
  const at = (t: number) => { him.rig.apply(sampleClip(CLIPS.ref_card, t, newPose())); root.updateMatrixWorld(true); return new V3().setFromMatrixPosition(card.matrixWorld).applyMatrix4(by.chest.matrixWorld.clone().invert()).add(J); };
  /** how far in front of him the shirt is there: the nearest corner of its front */
  const cloth = (p: THREE.Vector3) => { let z = 0, near = 9; for (let i = 0; i < P.count; i++) { if (R.getX(i) !== 1 || P.getZ(i) < 0.05) continue; const d = Math.hypot(P.getX(i) - p.x, P.getY(i) - p.y); if (d < near) { near = d; z = P.getZ(i); } } return z; }, ends = [CARD.FROM, CARD.TO].map(at);
  check('kart sol göğüs cebinden çıkar ve oraya döner', ends.every((p) => p.x > POCKET.IN && p.x < POCKET.OUT && p.y > POCKET.LOW && p.y < POCKET.TOP && Math.abs(p.z - cloth(p)) < 0.06), ends.map((p) => `${cm(p.x)} solda, ${cm(p.y)} yüksekte, kumaştan ${cm(p.z - cloth(p))}`).join('  ve  '));
}

console.log('\n4. HAKEM VE KULÜPLER');
{
  letters.length = 0; numberTexture(0, ''); const none = letters.length; numberTexture(9, 'ATEŞ'); check('hakemin sırtında ve şortunda numara yok, oyuncununki yerinde', none === 0 && letters.filter((s) => s === '9').length === 4 && letters.includes('ATEŞ')); writes = true;
  const { Actors } = await import('../src/game/actors.ts'), { Sim } = await import('../src/game/sim.ts'), { STYLES } = await import('../src/game/styles.ts'), S = new Sim({ half: 80, difficulty: 0.76, seed: 21, human: false, style: STYLES[1] }, [0.86, 0.78]), men = new Actors(S, TEAMS[0], TEAMS[1]).a.map((b) => b.view);
  check('sahada üç hakem giyer, yirmi iki oyuncu giymez', men.length === 25 && men.every((v, i) => (i > 21 ? v.kit === neutral(TEAMS[0].kit, TEAMS[1].kit) && !v.look.num : v.kit.pattern !== 'referee' && v.look.num > 0)));
  const kits = TEAMS.flatMap((t) => [t.kit, t.alt, t.gk].map((k, i) => ({ k, n: `${t.short} ${['ilk', 'ikinci', 'kaleci'][i]}` }))); check('hiçbir kulübün formasında hakem deseni yok', kits.every(({ k }) => k.pattern !== 'referee'), `${kits.length} forma`);
  if (process.argv[2]) {
    const old = await import(pathToFileURL(resolve(process.argv[2], 'src/player/kit.ts')).href) as typeof import('../src/player/kit.ts'), said = (f: () => unknown) => { told.length = 0; f(); return told.join('\n'); };
    const other = kits.filter(({ k }) => said(() => shirtTexture(k)) !== said(() => old.shirtTexture(k))), nums = Array.from({ length: 11 }, (_, i) => i + 1).filter((i) => said(() => numberTexture(i, 'ATEŞ')) !== said(() => old.numberTexture(i, 'ATEŞ')));
    check('kulüplerin bütün formaları ve numaraları eskisiyle çizgisi çizgisine aynı', !other.length && !nums.length && JSON.stringify(TEAMS) === JSON.stringify(old.TEAMS), other.map((x) => x.n).join(', '));
  } else console.log('       eski bir kopyanın klasörü verilmedi, kulüp formaları onunla karşılaştırılmadı');
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi doğru'); process.exit(bad ? 1 : 0);
