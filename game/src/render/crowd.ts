import * as THREE from 'three';
import { clamp, Rng } from '../core/math.ts';
import { airU } from './daylight.ts';
import type { Ground } from './grounds.ts';
import { CD, inBay, ringLength, ringPoint, SD, standHalf, standPoint } from './stadium.ts';
import { ACT, ACT_DATA, ACTS, BAKE, belongs, cards, CRESTS, figure, FLAG, FRAMES, LOOK_DATA, LOOKS, MIX, Mood, PERSON, SHEET, type Match } from './supporters.ts';
import { CARD, pile, PLACES, Tifo } from './tifo.ts';
import type { Ev } from '../game/types.ts';
import type { Kit } from '../player/kit.ts';
import type { Quality } from './post.ts';

const CW = 96, CH = 160; /** sheets over the front wall, all of them in one picture, and the size of each in it */ const SHEETS = 6, SW = 1024, SH = 128;
/** the lower tier is cut into blocks all the way round. For a lens down on the pitch the first rows of a block are real people: this many of them */
export const BLOCKS = 18, NEAR: Record<Quality, number> = { low: 3, medium: 6, high: 9 };
/** From how near, in metres: from where a penalty is filmed it is the two blocks behind the goal, and not one more while that lens pushes in after the strike. Then the height of that lens, and the one from which nobody is real any more: the match camera (4.6 at its lowest, for a man alone with the keeper) only ever sees the painted ones, however close it gets to a stand */
const FAR = 38, LENS = 2.35, TOP = 4.3;
/** The renderer asks for every camera that is about to draw, so the big screens and the reflections get their own answer. The higher the lens, the nearer it has to be: one that climbs changes a stand block by block. A little more once they are there, or a hand-held lens on the very border would make a block flicker */
class Rows extends THREE.LOD {
  override update(cam: THREE.Camera) { const e = cam.matrixWorld.elements, men = this.levels[0].object, near = FAR * Math.sqrt(clamp((TOP - e[13]) / (TOP - LENS), 0, 1)); men.visible = near > 0 && Math.hypot(e[12] - this.position.x, e[14] - this.position.z) < near + (men.visible ? 0.8 : 0); }
}
const DEEP = NEAR.high, SKIN = ['#e4b69c', '#d1a083', '#bb8767', '#966547', '#6f4731', '#4a2f24'], HAIR = ['#15100c', '#2a1a10', '#4a2c16', '#0e0b09', '#7d5227', '#6a6460', '#a07d50'];
/** nothing up there is as bright as the ball: jackets for a night match, and few of them light */
const COATS = ['#2a2f3a', '#1c2028', '#3c4454', '#545c69', '#6f6a60', '#877d6b', '#4a3a30', '#5b2a30', '#2c4258', '#35503f', '#79828e', '#989184', '#3f3550', '#80543a', '#23262b'], JEANS = ['#28354d', '#1b1f28', '#3d4d6b', '#4b4238', '#15171c', '#5f594f'];
const flat = (l: string[]) => new Float32Array(l.flatMap((s) => new THREE.Color(s).toArray())), root = (s: string) => new THREE.Color(s).toArray().map((v) => Math.round(Math.sqrt(v) * 255));
/** cloth is no lamp: a little washed out, and white stays well below the white of the ball */
const dye = (s: string) => { const c = new THREE.Color(s), y = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722; return c.lerp(new THREE.Color(y, y, y), 0.1).multiplyScalar(Math.min(1, 0.5 / Math.max(c.r, c.g, c.b))); };

/** how many lots of friends sit side by side all the way round, 3.5 m each, three rows deep */
const LOTS = 110;
/** Who has come with whom, 0..1, the same number for all of them. round = 0..1 along the ring; the edges are ragged, or the stand would look tiled */
const lotOf = (round: number, row: number, tier: number) => { const r = Math.floor(row / 3), k = Math.floor(round * LOTS + 0.5 * (r % 2) + 0.3 * Math.sin(row * 2.3)); return new Rng(k * 7919 + r * 104729 + tier * 1299709 + 1).next(); };

/** metres along a stand of the compact ground from t to the nearest of the columns, first = 0, or stairs, first = half a bay: both stand one bay apart */
const beside = (t: number, first: number) => Math.abs(t - first - CD.bay * Math.round((t - first) / CD.bay));

/** people on their way into a buffer */
interface Crew { n: number; P: number[]; A: number[]; C: number[]; L: number[]; F: number[]; S: number[] }
const crew = (): Crew => ({ n: 0, P: [], A: [], C: [], L: [], F: [], S: [] });
interface Block { lod: Rows; geo: THREE.InstancedBufferGeometry; /** how many people sit in the first 1, 2, 3.. rows */ cut: number[] }

export class Crowd {
  mesh!: THREE.Mesh; flags!: THREE.Mesh; /** what they hold up, if there is anything */ held!: THREE.Mesh; banners = new THREE.Group(); mood = new Mood(); tifo = new Tifo(); blocks: Block[] = []; private body = figure();
  u = {
    uCol: { value: null as THREE.Texture | null }, uMask: { value: null as THREE.Texture | null }, uTime: { value: 0 }, uHome: { value: 0.3 }, uAway: { value: 0.3 }, uHold: { value: 0 }, uBrink: { value: 0 }, uWave: { value: -1 }, uPow: { value: 1 }, uFlashes: { value: 0.25 }, uNearCut: { value: 0 }, uBall: { value: new THREE.Vector3() },
    uNow: { value: this.mood.now }, uWas: { value: this.mood.was }, uLift: { value: new THREE.Vector2(0.3, 0.3) }, uTurn: { value: new THREE.Vector2() }, uPat: { value: new THREE.Vector2() }, uReal: { value: new Float32Array(BLOCKS) }, uRows: { value: 0 },
    uShow: { value: this.tifo.show }, uWay: { value: this.tifo.way }, uSpot: { value: PLACES[0].spot }, uArea: { value: PLACES[0].area }, /** a card, metres across: his neighbour sits 0.56 m away */ uWide: { value: 0.54 },
    uShade: airU.uShade, uSun: airU.uSun, uAmb: airU.uAmb, uHaze: airU.uHaze, uMist: airU.uMist, uFlood: airU.uFlood, uAct: { value: ACT_DATA }, uLook: { value: LOOK_DATA }, uSkin: { value: flat(SKIN) }, uHair: { value: flat(HAIR) }, uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() }, uC3: { value: new THREE.Color() }, uD1: { value: new THREE.Color() }, uD2: { value: new THREE.Color() }, uD3: { value: new THREE.Color() },
  };

  /** everybody in every pose, painted by two draw calls: the same bodies that stand in the front rows */
  bakeAtlas(r: THREE.WebGLRenderer, _kit?: Kit) {
    const n = FRAMES.length, W = n * CW, H = LOOKS.length * CH, mk = () => new THREE.WebGLRenderTarget(W, H, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4, colorSpace: THREE.NoColorSpace }), rt = [mk(), mk()], pass = { value: 0 };
    const g = this.shape(), B: number[] = [], up: number[] = []; LOOKS.forEach((_, y) => FRAMES.forEach(([a, t, s], x) => { B.push(x, y, ACT[a], t / ACTS[a][19]); up.push(s); })); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.setAttribute('iUp', new THREE.InstancedBufferAttribute(new Float32Array(up), 1)); g.instanceCount = up.length;
    const m = new THREE.ShaderMaterial({ uniforms: { uPass: pass, uAct: this.u.uAct, uLook: this.u.uLook }, side: THREE.DoubleSide, vertexShader: BAKE.vertex, fragmentShader: BAKE.fragment }), all = new THREE.Mesh(g, m), sc = new THREE.Scene(), cam = new THREE.Camera(); all.frustumCulled = false; sc.add(all);
    const old = r.getRenderTarget(), ac = r.autoClear, cc = r.getClearColor(new THREE.Color()).clone(), ca = r.getClearAlpha(), tm = r.toneMapping, sh = r.shadowMap.enabled; r.autoClear = false; r.setClearColor(0x000000, 0); r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = false;
    rt.forEach((t, p) => { pass.value = p; r.setRenderTarget(t); r.clear(); r.render(sc, cam); });
    r.setRenderTarget(old); r.autoClear = ac; r.setClearColor(cc, ca); r.toneMapping = tm; r.shadowMap.enabled = sh; g.dispose(); m.dispose(); this.u.uCol.value = rt[0].texture; this.u.uMask.value = rt[1].texture;
  }
  private shape() { const g = new THREE.InstancedBufferGeometry(); g.setIndex(this.body.index); for (const k of ['position', 'normal', 'part']) g.setAttribute(k, this.body.attributes[k]); return g; }
  private fill(g: THREE.InstancedBufferGeometry, c: Crew) { const set = (k: string, a: Float32Array | Uint8Array, n: number, norm = false) => g.setAttribute(k, new THREE.InstancedBufferAttribute(a, n, norm)); set('iP', new Float32Array(c.P), 3); set('iA', new Float32Array(c.A), 4); set('iC', new Uint8Array(c.C), 4, true); set('iL', new Uint8Array(c.L), 4, true); g.instanceCount = c.n; }

  /** another club visits: its corner, its scarves and its flags change colour, nothing has to be loaded */
  recolor(away: Kit) { this.kit(away, 'D', 'y'); }
  /** another club plays at home: the rest of the ground follows it, and its people paint their sheets again. cheer = what they write on one of them */
  host(home: Kit, cheer: string) { this.kit(home, 'C', 'x'); this.paint(home, cheer); }
  private kit(k: Kit, c: 'C' | 'D', p: 'x' | 'y') { const u = this.u; [k.shirt, k.shirt2, k.accent].forEach((s, i) => u[`u${c}${(i + 1) as 1 | 2 | 3}`].value.copy(dye(s))); u.uPat.value[p] = Math.max(0, CRESTS.indexOf(k.pattern)); /* nobody holds up the colours of a club that is not here any more */ this.tifo.calm(); this.encore.calm(); }

  build(scene: THREE.Scene, home: Kit, away: Kit, density = 1, cheer = 'HAYDİ!') {
    this.kit(home, 'C', 'x'); this.kit(away, 'D', 'y'); const R = new Rng(5), o = { x: 0, z: 0, nx: 0, nz: 0 }, all = crew(), near = Array.from({ length: BLOCKS }, crew), cut = near.map(() => [] as number[]), coats = COATS.map(root), jeans = JEANS.map(root), tone = [0, 0, 1, 1, 1, 2, 2, 3, 4, 5], hair = [0, 0, 1, 1, 1, 2, 2, 3, 3, 4, 5, 6];
    /** somebody for the place at o, h metres up, s = metres along his row, round = the same as 0..1. Row 0.. of tier 0 = the lower rows, 1 = the upper ones, 2 = the steep deck of the compact ground, as close to the pitch as the lower rows are */
    const somebody = (D: Rng, h: number, s: number, round: number, tier: number, ri: number) => {
      // visitors: one loud corner. The home end behind the left goal never sits down. Everywhere else livelier and quieter patches, and in them livelier and quieter lots
      const close = tier !== 1, guest = (o.x > 38 && o.z < -18 && close) || (o.x > 46 && o.z < -26), end = close && o.x < -45, behind = close && Math.abs(o.x) > 45, lot = lotOf(round, ri, tier), luck = 0.5 * D.next() + 0.5 * lot, patch = 0.5 + 0.5 * Math.sin(s * 0.19 + ri * 0.13) * Math.sin(s * 0.071 + tier * 2), zeal = guest || end ? 0.68 + 0.32 * luck : tier ? 0.10 + 0.36 * luck + 0.16 * patch : o.z > 30 ? 0.12 + 0.36 * luck + 0.16 * patch : 0.18 + 0.38 * luck + 0.26 * patch;
      // friends dress alike: one lot in shirts, the next one in jackets, now and then one in the second colour. Behind the goals more of them show whose they are
      const shirts = (guest || end ? 0.66 : behind ? 0.62 : 0.54) + 0.9 * (((lot * 7.3) % 1) - 0.5), second = (lot * 13.7) % 1 < 0.22;
      const back = 0.42 + D.range(-0.07, 0.07), at = [o.x + o.nx * back, h, o.z + o.nz * back], look = D.pick(MIX), who = [look, D.next(), belongs(guest ? 1 : 0, lot), zeal], fan = D.next() < (guest ? 0.94 : 0.34 + 0.6 * zeal + (behind ? 0.1 : 0)), code = fan && D.next() < shirts ? (second ? 2 : 1) : 0, k = 1 - 0.5 * D.next() ** 1.6, face = Math.atan2(-o.nx, -o.nz);      // shirts of many seasons, some of them washed a hundred times
      const c = code ? [k * 255, k * 252, k * 255] : D.pick(coats).map((v) => v * D.range(0.9, 1.08)), l = D.pick(jeans), body = D.pick(tone) + 6 * (look === 10 ? 5 : D.pick(hair));
      return { at, add: (q: Crew) => { q.n++; q.P.push(at[0], at[1], at[2]); q.A.push(who[0], who[1], who[2], who[3]); q.C.push(Math.min(255, c[0]), Math.min(255, c[1]), Math.min(255, c[2]), code * 85); q.L.push(l[0], l[1], l[2], body); q.F.push(face); } };
    };
    const row = (d: number, h: number, tier: number, ri: number) => {
      const L = ringLength(d), n = Math.floor(L / 0.56), aisle = 15.5;
      for (let i = 0; i < n; i++) {
        const s = (i + 0.5) * (L / n) + R.range(-0.07, 0.07); if (((s / L) * Math.round(L / aisle)) % 1 < 1.25 / aisle) continue; ringPoint(d, s, o);
        if (tier === 0 && ri >= 8 && ri <= 16 && SD.vom.some((v) => Math.hypot(o.x - (v[0] + v[2] * d), o.z - (v[1] + v[3] * d)) < 2.1)) continue;
        if (R.next() > (tier ? 0.91 : 0.955) * density) continue;
        const who = somebody(R, h, s, s / L, tier, ri), block = tier === 0 && ri < DEEP ? Math.floor((s / L) * BLOCKS) % BLOCKS : -1;
        if (tier === 0 && inBay(who.at[0], who.at[2], 0.3)) continue;      // the dugouts have taken these seats, everybody else keeps his
        who.add(all); all.S.push(block + 1, ri, 0, 0); if (block >= 0) who.add(near[block]);
      }
      if (tier === 0 && ri < DEEP) near.forEach((q, b) => cut[b].push(q.n));
    };
    let kept = 0; SD.low.forEach(([d, h], i) => { if (i < SD.low.length - 1) row(d, h, 0, i); if (i === CD.low - 2) kept = all.n; });
    SD.upp.forEach(([d, h], i) => i < SD.upp.length - 1 && row(d, h, 1, i));

    // The compact ground: the first rows are the same in both, the very same people sit there. Behind them the steep deck, one on every seat of art/build_compact.py: not on the stairs, not where a column stands, nobody on the last row, that is the way out. With dice of its own, or everybody in the other ground would change places
    const few: Crew = { n: kept, P: all.P.slice(0, kept * 3), A: all.A.slice(0, kept * 4), C: all.C.slice(0, kept * 4), L: all.L.slice(0, kept * 4), F: all.F.slice(0, kept), S: all.S.slice(0, kept * 4) }, D = new Rng(23), wide = [0, 1, 2, 3].map((side) => 2 * standHalf(side, 23)), round = wide.reduce((a, b) => a + b);
    for (let side = 0, from = 0; side < 4; from += wide[side++]) CD.upp.slice(0, -1).forEach(([e, h], j) => {
      const n = Math.floor((standHalf(side, e) - 0.7) / 0.56); for (let i = -n; i < n; i++) {
        const seat = (i + 0.5) * 0.56; if (beside(seat, CD.bay / 2) < CD.aisle + 0.14 || (j === CD.column.row && beside(seat, 0) < CD.column.clear) || D.next() > 0.91 * density) continue;
        const s = from + wide[side] / 2 + seat; standPoint(side, seat + D.range(-0.07, 0.07), e, o); somebody(D, h, s, s / round, 2, j).add(few); few.S.push(0, 0, 0, 0);
      }
    });

    const C = cards(BLOCKS), paint = new THREE.ShaderMaterial({ uniforms: this.u, alphaToCoverage: true, side: THREE.DoubleSide, vertexShader: C.vertex, fragmentShader: C.fragment }), card = new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3);
    const painted = (q: Crew) => {
      const g = new THREE.InstancedBufferGeometry(), m = new THREE.Mesh(g, paint); g.setAttribute('position', card); g.setIndex([0, 1, 2, 0, 2, 3]); this.fill(g, q); g.setAttribute('iS', new THREE.InstancedBufferAttribute(new Uint8Array(q.S), 4)); m.frustumCulled = false; scene.add(m);
      // by the time the cards are drawn every block has its answer, and they follow it: nobody is there twice, nobody is missing
      m.onBeforeRender = () => this.blocks.forEach((b, i) => { this.u.uReal.value[i] = b.lod.levels[0].object.visible ? 1 : 0; }); return m;
    };
    this.mesh = painted(all); const small = painted(few);
    const real = new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.DoubleSide, vertexShader: PERSON.vertex, fragmentShader: PERSON.fragment });
    near.forEach((q, b) => {
      const mid = [0, 1, 2].map((k) => { let s = 0; for (let i = 0; i < q.n; i++) s += q.P[i * 3 + k]; return s / Math.max(1, q.n); }); let far = 0; for (let i = 0; i < q.n; i++) far = Math.max(far, Math.hypot(q.P[i * 3] - mid[0], q.P[i * 3 + 1] - mid[1], q.P[i * 3 + 2] - mid[2]));
      const geo = this.shape(); this.fill(geo, q); geo.setAttribute('iF', new THREE.InstancedBufferAttribute(new Float32Array(q.F), 1)); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), far + 2.4); const lod = new Rows(); lod.position.set(mid[0], mid[1], mid[2]); lod.addLevel(new THREE.Mesh(geo, real)); scene.add(lod); this.blocks.push({ lod, geo, cut: cut[b] });
    });
    // what some of them have brought along. Where people sit further apart the cards are wider
    const sheet = new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.DoubleSide, vertexShader: CARD.vertex, fragmentShader: CARD.fragment }), held = [pile(all, 0, sheet), pile(few, 1, sheet)]; scene.add(...held); if (density < 1) this.u.uWide.value = 0.66;
    this.detail(density < 1 ? 'low' : 'high'); const flags = this.wave(scene, R); this.halls = [{ mesh: this.mesh, flags: flags[0], held: held[0] }, { mesh: small, flags: flags[1], held: held[1] }]; this.show(0); this.hang(scene); this.paint(home, cheer); return all.n;
  }
  /** everybody on the cards, the flags and what is held up in either ground. The real people, the sheets and all the shaders are the same in both */ private halls: { mesh: THREE.Mesh; flags: THREE.Mesh; held: THREE.Mesh }[] = [];
  /** the ground they sit in: Stadium.show(). It comes with the first picture of a match, when they may have begun to hold something up already: that goes on, in the blocks of the other ground */
  show(ground: Ground) { this.halls.forEach((q, i) => { q.mesh.visible = q.flags.visible = i === ground; q.held.visible = false; }); ({ mesh: this.mesh, flags: this.flags, held: this.held } = this.halls[ground]); this.held.visible = this.shown.busy; this.u.uSpot.value = PLACES[ground].spot; this.u.uArea.value = PLACES[ground].area; }
  /** how many rows of a block are real */
  detail(q: Quality) { const rows = this.u.uRows.value = NEAR[q]; for (const b of this.blocks) b.geo.instanceCount = b.cut[rows - 1]; }

  /** flags on poles: most in the home end, some in the corner of the visitors, a few along the far side. None in the lower rows behind a goal, that place belongs to the ball. One lot for either ground */
  private wave(scene: THREE.Scene, R: Rng): THREE.Mesh[] {
    const X = 14, Y = 6, V: number[] = [], K: number[] = [], I: number[] = []; for (let y = 0; y <= Y; y++) for (let x = 0; x <= X; x++) { V.push(x / X, y / Y - 0.5, 0); K.push(0); if (x < X && y < Y) { const a = y * (X + 1) + x; I.push(a, a + 1, a + X + 1, a + 1, a + X + 2, a + X + 1); } }
    { const a = K.length; for (const y of [0, 1]) for (let i = 0; i < 4; i++) { V.push(Math.cos(i * 1.571) * 0.02, y, Math.sin(i * 1.571) * 0.02); K.push(1); } for (let i = 0; i < 4; i++) { const b = a + i, c = a + ((i + 1) % 4); I.push(b, c, b + 4, c, c + 4, b + 4); } }
    const o = { x: 0, z: 0, nx: 0, nz: 0 }, P: number[] = [], A: number[] = [], F: number[] = [], spots: [number, number, (r: number) => boolean][] = [[8, 1, () => o.x > 42 && o.z < -20], [20, 0, (r) => o.x < -52 && (Math.abs(o.z) > 11 || r > 14)], [8, 0, () => o.z < -40 && Math.abs(o.x) < 38], [4, 0, () => o.x > 52 && o.z > 12 && o.z < 30]];
    for (const [n, side, ok] of spots) for (let i = 0; i < n; i++) { let r = 0; do { r = R.int(side || i % 3 ? 3 : 8, 20); ringPoint(SD.low[r][0], R.next() * ringLength(SD.low[r][0]), o); } while (!ok(r) || P.some((_, k) => k % 3 === 0 && Math.hypot(P[k] - o.x, P[k + 2] - o.z) < 2.6)); P.push(o.x + o.nx * 0.4, SD.low[r][1], o.z + o.nz * 0.4); A.push(R.next(), side, i % 4, R.range(0.8, 1.08)); F.push(Math.atan2(-o.nx, -o.nz)); }
    // the compact ground: some in its lower rows, most in the first rows of the deck, where the cloth still flies below the steel of the roof, beside the columns and inside the ends of the stand. Behind a goal only from high up
    const D = new Rng(31), P2: number[] = [], A2: number[] = [], F2: number[] = [], steep: [number, number, () => boolean][] = [[8, 1, () => o.x > 42 && o.z < -20], [20, 0, () => o.x < -52 && (Math.abs(o.z) > 11 || Math.abs(o.x) > SD.A + 12)], [8, 0, () => o.z < -40 && Math.abs(o.x) < 38], [4, 0, () => o.x > 52 && o.z > 12 && o.z < 30]];
    for (const [n, side, ok] of steep) for (let i = 0; i < n; i++) {
      let h = 0, free = false; do {
        const j = D.int(0, 12), low = j < 4; if (low) { const [d, y] = SD.low[j + 3]; ringPoint(d, D.next() * ringLength(d), o); h = y; free = true; } else { const [e, y] = CD.upp[j - 2], k = D.int(0, 3), W = standHalf(k, e) - 2.6, t = D.range(-W, W); standPoint(k, t, e, o); h = y; free = Math.abs(e - CD.column.out) > 2.6 || beside(t, 0) > 2.3; }
      } while (!free || !ok() || P2.some((_, k) => k % 3 === 0 && Math.hypot(P2[k] - o.x, P2[k + 2] - o.z) < 2.6)); P2.push(o.x + o.nx * 0.4, h, o.z + o.nz * 0.4); A2.push(D.next(), side, i % 4, D.range(0.8, 1.08)); F2.push(Math.atan2(-o.nx, -o.nz));
    }
    const at = new THREE.Float32BufferAttribute(V, 3), part = new THREE.Float32BufferAttribute(K, 1), cloth = new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.DoubleSide, vertexShader: FLAG.vertex, fragmentShader: FLAG.fragment });
    return [[P, A, F], [P2, A2, F2]].map(([p, a, f]) => {
      const g = new THREE.InstancedBufferGeometry(), m = new THREE.Mesh(g, cloth); g.setAttribute('position', at); g.setAttribute('part', part); g.setIndex(I); g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(p), 3)); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.setAttribute('iF', new THREE.InstancedBufferAttribute(new Float32Array(f), 1)); g.instanceCount = f.length;
      m.frustumCulled = false; scene.add(m); return m;
    });
  }
  /** hand painted sheets over the front wall: one picture, one draw call for all of them */
  private hang(scene: THREE.Scene) {
    const n = SHEETS, cv = document.createElement('canvas'), V: number[] = [], N: number[] = [], U: number[] = [], S: number[] = [], I: number[] = []; cv.width = SW; cv.height = SH * n;
    for (let i = 0; i < n; i++) {
      const X = 32, Y = 3, a = V.length / 3, side = i > 3, mid = side ? [-(SD.A - 0.9) + 0.08, 1.32, i === 4 ? -12 : 13] : [-34 + i * 17, 1.32, -(SD.B - 0.9) + 0.08]; for (let v = 0; v <= Y; v++) for (let x = 0; x <= X; x++) { const c = (x / X - 0.5) * 9.2; V.push(mid[0] + (side ? 0 : c), mid[1] + (v / Y - 0.5) * 1.15, mid[2] - (side ? c : 0)); N.push(side ? 1 : 0, 0, side ? 0 : 1); U.push(x / X, 1 - (i + 1 - v / Y) / n); S.push(x / X, v / Y, i); if (x < X && v < Y) { const b = a + v * (X + 1) + x; I.push(b, b + 1, b + X + 1, b + 1, b + X + 2, b + X + 1); } }
    }
    const tx = (this.sheet = new THREE.CanvasTexture(cv)); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('sheet', new THREE.Float32BufferAttribute(S, 3)); g.setIndex(I);
    this.banners.add(new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uMap: { value: tx }, uTime: this.u.uTime, uPow: this.u.uPow, ...airU }, side: THREE.DoubleSide, vertexShader: SHEET.vertex, fragmentShader: SHEET.fragment }))); scene.add(this.banners);
  }
  private sheet!: THREE.CanvasTexture; private painted = '';
  /** the same sheets in the colours of whoever plays at home, with the paint that is easiest to read on that cloth */
  private paint(home: Kit, cheer: string) {
    const key = home.shirt + cheer; if (this.painted === key) return; this.painted = key; const words = ['90+ İNANCI', cheer, 'BU ŞEHİR UYUMAZ', 'NONAME SOCCER', 'KUZEY TRİBÜNÜ', 'SES VER!'], q = (this.sheet.image as HTMLCanvasElement).getContext('2d')!, R = new Rng(41), W = SW, H = SH, lum = (s: string) => { const c = new THREE.Color(s); return c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722 + 0.05; }, on = lum(home.shirt), far = (s: string) => Math.max(on / lum(s), lum(s) / on), dark = far(home.accent) > far(home.shirt2) ? home.accent : home.shirt2;
    words.forEach((t, i) => {
      const y = i * H, ink = i % 2 ? home.shirt : dark, cloth = i % 2 ? dark : home.shirt; q.save(); q.beginPath(); q.rect(0, y, W, H); q.clip(); q.fillStyle = cloth; q.fillRect(0, y, W, H);
      q.globalAlpha = 0.05; for (let k = 0; k < 40; k++) { q.fillStyle = k % 2 ? '#000' : '#fff'; q.fillRect(R.next() * W, y, 6 + R.next() * 60, H); }      // creases of a sheet that was folded in a bag
      q.globalAlpha = 1; q.fillStyle = ink; q.font = "96px 'Anton'"; q.textAlign = 'center'; q.textBaseline = 'middle'; q.translate(W / 2, y + 70); q.rotate(R.range(-0.006, 0.006)); const w = q.measureText(t).width; if (w > 940) q.scale(940 / w, 1); q.fillText(t, 0, 0); q.setTransform(1, 0, 0, 1, 0, 0);
      q.globalAlpha = 0.16; q.fillStyle = cloth; for (let k = 0; k < 46; k++) q.fillRect(R.next() * W, y + 18 + R.next() * 100, 30 + R.next() * 130, 1 + R.next() * 2.4);      // the brush ran dry
      q.globalAlpha = 0.32; q.fillStyle = '#000'; q.fillRect(0, y, W, 4); q.fillRect(0, y + H - 5, W, 5); q.globalAlpha = 0.8; for (let k = 0; k <= 4; k++) { q.beginPath(); q.arc(14 + (k / 4) * (W - 28), y + 12, 4, 0, 7); q.fill(); } q.restore();
    });
    this.sheet.needsUpdate = true;
  }

  /** another match: they have heard of nothing yet, and nobody holds anything up */
  calm() { this.mood.calm(); this.tifo.calm(); this.encore.calm(); }
  /** the match is about to begin, `seed` is its number; walk = both teams are only coming out: see Tifo.welcome() */
  welcome(seed: number, walk: boolean) { this.tifo.welcome(seed, this.u.uTime.value, walk); }
  /** something has happened in the match */
  hear(e: Ev, S: Match) { this.mood.hear(e, S); this.tifo.hear(e, S, this.u.uTime.value, this.mood.late); }

  /** what they have heard in the replay that is on, and what they hold up in it */ private again = new Mood(); private encore = new Tifo(); private shown = this.tifo;
  /** A goal is shown again, and up there too it is the time of the picture. Nobody is wound back: they only get other news to live by, none at first and the goal `e` from the moment it is in. `mood` goes on meanwhile as if nothing had been shown */
  retell(e: Ev | null, S: Match) { const m = this.again, q = this.encore, t = this.u.uTime.value; m.calm(); m.t = t; m.late = this.mood.late; q.follow(this.tifo); if (e) { m.hear(e, S); q.hear(e, S, t, m.late); } this.follow(m, q); }
  /** back to the match */
  live() { this.follow(this.mood, this.tifo); }
  private follow(m: Mood, q: Tifo) { this.u.uNow.value = m.now; this.u.uWas.value = m.was; this.u.uShow.value = q.show; this.u.uWay.value = q.way; this.shown = q; }

  /** once a frame: how much the match excites either side, hold = 1 while everybody waits for a penalty, and where the ball is */
  update(dt: number, home: number, away: number, hold: number, ball: THREE.Vector3) { const m = this.mood, u = this.u; m.step(dt, u.uTime.value, home, away, hold, ball); this.tifo.step(u.uTime.value, m.brink > 0.4 || hold > 0.5); this.encore.step(u.uTime.value, false); if (this.held) this.held.visible = this.shown.busy; u.uHome.value = m.home; u.uAway.value = m.away; u.uHold.value = m.hold; u.uBrink.value = m.brink; u.uLift.value.fromArray(m.lift); u.uTurn.value.fromArray(m.turn); u.uBall.value.copy(ball); }
}
