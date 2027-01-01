import * as THREE from 'three';
import { clamp } from '../core/math.ts';
import { F } from '../game/field.ts';

/*
 * A goal the way its makers build it, all but the netting itself (goal.ts). Posts and bar are drawn from white aluminium, round in front, with a slot along the back that the netting is hooked into; in the
 * corners they are cut at 45 degrees and welded. A galvanised pipe keeps the netting down on the grass, laced to it and pinned. Two poles stand free behind the goal, and their stays pull the upper corners of
 * the netting back. None of it is ever touched: what the ball meets is in mouth.ts, and the opening is exactly as wide and as high as it is there.
 * Metres; x goes into the goal, y up, z to the side. Built once, both goals share it. tools/woodwork.ts measures it.
 */
const { GW, GH, GD, POST } = F, TAU = Math.PI * 2;
/** the pipe on the grass: how far outside of the netting its middle lies and how high, its radius and that of its bends, and where it leaves the post */
const RAIL = { OUT: 0.05, Y: 0.034, R: 0.028, BEND: 0.12, FROM: 0.06 };
/** the poles behind the goal: where they stand, radius, height of the pipe, of the eye that holds the stay and of the cleat it is made fast to */
const POLE = { X: GD + 0.9, Z: GW + 0.5, R: 0.036, TOP: 2.8, EYE: 2.722, CLEAT: 1.15 };
/** the slot along the back of posts and bar: half its angle, and how deep it is */
const SLOT = 0.085, DEEP = 0.013;
/** the weld in the corners: half as wide as this, so deep, and this bright */
const WELD = { WIDE: 0.0045, DEEP: 0.0028, SHADE: 0.6 };
/** a hook every three meshes of the netting, metres */
const HOOKS = (3 * 2 * GW) / 62;
/** hooks, bolts and pins are only there for a lens nearer than this: further away they are less than a pixel and would only twinkle */
const FINE = 26;
const PAINT = '#eef0f2', ZINC = '#b8bfc6', DULL = '#878f97', RUBBER = '#4a5158', PLASTIC = '#e3e6e8', CORD = '#d3d7da', STAY = '#aab1b7';

const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), UP = at(0, 1, 0), A = at(0, 0, 0), B = at(0, 0, 0), D = at(0, 0, 0), E = at(0, 0, 0), VIEW = new THREE.Vector4();
/** how much of the way of the upper corners of the netting a piece of rope goes with them: that with z < 0, the other one */
type Tug = readonly [number, number];
const LOOSE: Tug = [0, 0];
/** one section of a drawn bar: where it is along the bar, for a point so far on its outer side; how much thinner it is there, and how bright */
interface Ring { along: (out: number) => number; cut?: number; shade?: number }
/** a line along posts and bar: angle from the back, radius, the way it faces, how much light gets there. OUTLINE has them in strips with a sharp edge between them, round the front and through the slot */
type Facet = [angle: number, r: number, faces: number, shade: number];
const OUTLINE: Facet[][] = [
  Array.from({ length: 29 }, (_, i): Facet => { const a = SLOT + (i / 28) * (TAU - 2 * SLOT); return [a, POST, a, 1]; }),
  [[-SLOT, POST, TAU / 4, 0.55], [-SLOT, POST - DEEP, TAU / 4, 0.16]], [[-SLOT, POST - DEEP, 0, 0.16], [SLOT, POST - DEEP, 0, 0.16]], [[SLOT, POST - DEEP, -TAU / 4, 0.16], [SLOT, POST, -TAU / 4, 0.55]],
];

/** gathers parts into one mesh, each in a colour of its own. For ropes every point also knows how thick the rope is and where it is tied to */
class Pile {
  private pos: number[] = []; private way: number[] = []; private tint: number[] = []; private index: number[] = []; private thick: number[] = []; private tug: number[] = [];
  private get count() { return this.pos.length / 3; }
  private put(p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color, shade = 1, thick = 0, tug = LOOSE) { this.pos.push(p.x, p.y, p.z); this.way.push(n.x, n.y, n.z); this.tint.push(c.r * shade, c.g * shade, c.b * shade); this.thick.push(thick); this.tug.push(...tug); }
  /** any shape of three.js */
  add(g: THREE.BufferGeometry, colour: string, thick = 0, tug = LOOSE) {
    const { position: p, normal: n } = g.attributes, c = new THREE.Color(colour), from = this.count, ix = g.index!; for (let i = 0; i < p.count; i++) this.put(A.fromBufferAttribute(p, i), B.fromBufferAttribute(n, i), c, 1, thick, tug); for (let i = 0; i < ix.count; i++) this.index.push(from + ix.getX(i));
  }
  /** a rope or a bent pipe through these points */
  tube(path: THREE.Vector3[], r: number, colour: string, sides = 6, tug: (i: number) => Tug = () => LOOSE) {
    const c = new THREE.Color(colour), n = at(0, 0, 0), from = this.count, last = path.length - 1;
    path.forEach((p, i) => {
      const t = D.subVectors(path[Math.min(last, i + 1)], path[Math.max(0, i - 1)]).normalize(); if (!i) n.set(Math.abs(t.y) < 0.9 ? 0 : 1, Math.abs(t.y) < 0.9 ? 1 : 0, 0); n.addScaledVector(t, -n.dot(t)).normalize(); E.crossVectors(t, n);      // the ring is carried along the path and never twists
      for (let k = 0; k < sides; k++) { const a = (k / sides) * TAU; B.copy(n).multiplyScalar(Math.cos(a)).addScaledVector(E, Math.sin(a)); this.put(A.copy(p).addScaledVector(B, r), B, c, 1, r, tug(i)); }
    });
    for (let i = 0; i < last; i++) for (let k = 0; k < sides; k++) { const a = from + i * sides + k, b = from + i * sides + ((k + 1) % sides); this.index.push(a, b, a + sides, b, b + sides, a + sides); }
  }
  /** turned on a lathe around an upright axis at x, z: radius and height from the bottom to the top, every edge sharp */
  turned(profile: [r: number, y: number][], x: number, z: number, colour: string, sides = 20) {
    const c = new THREE.Color(colour); for (let i = 1; i < profile.length; i++) {
      const [r0, y0] = profile[i - 1], [r1, y1] = profile[i], l = Math.hypot(r1 - r0, y1 - y0), from = this.count;
      for (let k = 0; k <= sides; k++) { const a = (k / sides) * TAU, u = Math.cos(a), w = Math.sin(a); B.set(((y1 - y0) / l) * u, (r0 - r1) / l, ((y1 - y0) / l) * w); this.put(A.set(x + r0 * u, y0, z + r0 * w), B, c); this.put(A.set(x + r1 * u, y1, z + r1 * w), B, c); }
      for (let k = 0; k < sides; k++) { const q = from + 2 * k; this.index.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
    }
  }
  /** a bar with the outline above. `place` puts a point of it into the goal: x to the back, how far on its outer side, how far along */
  drawn(rings: Ring[], place: (x: number, out: number, along: number) => THREE.Vector3, colour: string) {
    const c = new THREE.Color(colour), zero = place(0, 0, 0);
    for (const strip of OUTLINE) {
      const from = this.count, w = strip.length; for (const { along, cut = 0, shade = 1 } of rings) for (const [a, r, faces, dim] of strip) { const out = (r - cut) * Math.sin(a); this.put(place((r - cut) * Math.cos(a), out, along(out)), place(Math.cos(faces), Math.sin(faces), 0).sub(zero).normalize(), c, dim * shade); }
      for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < w - 1; i++) { const q = from + j * w + i; this.quad(q, q + 1, q + w, q + w + 1); }
    }
  }
  /** left and right post are mirrored: whichever way round it is, a face looks where its normals do */
  private quad(a: number, b: number, c: number, d: number) {
    const p = (i: number, v: THREE.Vector3) => v.fromArray(this.pos, i * 3), o = p(a, A), n = D.crossVectors(p(b, B).sub(o), p(c, E).sub(o)); if (n.dot(E.fromArray(this.way, a * 3)) > 0) this.index.push(a, b, c, b, d, c); else this.index.push(a, c, b, b, c, d);
  }
  geometry(ropes = false) {
    const g = new THREE.BufferGeometry(), set = (name: string, a: number[], size: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, size)); set('position', this.pos, 3); set('normal', this.way, 3); set('color', this.tint, 3); if (ropes) { set('thick', this.thick, 1); set('tug', this.tug, 2); }
    g.setIndex(this.index); g.computeBoundingSphere(); if (ropes) g.boundingSphere!.radius += 0.8; /* the netting pulls them along */ return g;
  }
}

/** the pipe on the grass from the left post around the netting to the right one: straight, a bend, straight */
const SIDE = GD + RAIL.OUT - RAIL.BEND - RAIL.FROM, TURN = (RAIL.BEND * TAU) / 4, LONG = 2 * (SIDE + TURN + GW + RAIL.OUT - RAIL.BEND);
/** its middle d metres along the way, and which way the netting is from there */
function rail(d: number): [THREE.Vector3, THREE.Vector3] {
  const s = d > LONG / 2 ? 1 : -1, e = s > 0 ? LONG - d : d, a = clamp((e - SIDE) / RAIL.BEND, 0, TAU / 4), side = GW + RAIL.OUT - RAIL.BEND * (1 - Math.cos(a)) - Math.max(0, e - SIDE - TURN);
  return [at(RAIL.FROM + Math.min(e, SIDE) + RAIL.BEND * Math.sin(a), RAIL.Y, s * side), at(-Math.sin(a), 0, -s * Math.cos(a))];
}

/** `tie` = x and y of the upper corners of the netting, where the stays take hold of them */
function build([tx, ty]: readonly [number, number]) {
  const white = new Pile(), steel = new Pile(), fine = new Pile(), cords = new Pile();
  /** the sharp tip outside of a corner is filed off a little. Both bars lose the same there, so they still meet */
  const tip = (a: number, b: number) => Math.max(0, (a + b) / 2 - 0.062) * 0.6;
  /** cut along the 45 degrees: where the tip begins to be round, the edge of the weld, and the weld itself */
  const mitre = (end: (out: number) => number, s: number): Ring[] => [{ along: (o) => end(o) - s * 0.04 }, { along: (o) => end(o) - s * WELD.WIDE }, { along: end, cut: WELD.DEEP, shade: WELD.SHADE }];
  const bolt = (p: THREE.Vector3, way: THREE.Vector3) => fine.add(new THREE.CylinderGeometry(0.0085, 0.0085, 0.006, 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, way)).translate(p.x, p.y, p.z), ZINC);

  // ---- posts, bar, corners
  const bar = (s: number) => mitre((o) => s * (GW + o), s);
  white.drawn([...bar(-1).reverse(), { along: () => 0.22 - GW }, { along: () => GW - 0.22 }, ...bar(1)], (x, o, z) => { const t = tip(Math.abs(z) - GW, o); return at(x, GH + o - t, Math.sign(z) * (Math.abs(z) - t)); }, PAINT);
  for (const s of [-1, 1]) {
    white.drawn([{ along: () => -0.06 }, { along: () => 0.5 }, { along: () => GH - 0.22 }, ...mitre((o) => GH + o, 1)], (x, o, y) => { const t = tip(y - GH, o); return at(x, y - t, s * (GW + o - t)); }, PAINT);
    for (const a of [-0.75, 0.75]) { const c = Math.cos(a), o = Math.sin(a); bolt(at(POST * c, GH - 0.17, s * (GW + POST * o)), at(c, 0, s * o)); bolt(at(POST * c, GH + POST * o, s * (GW - 0.17)), at(c, o, 0)); }
    steel.turned([[0.125, -0.01], [0.125, 0.006], [0.112, 0.013], [POST, 0.013]], 0, s * GW, RUBBER, 24);      // the lid of the socket the post stands in
    steel.turned([[POST, 0.013], [0.0815, 0.016], [0.0815, 0.066], [POST, 0.071]], 0, s * GW, ZINC, 24);      // the clamp that holds the pipe
  }

  // ---- the pipe on the grass, its joints and the pins that go into the ground
  const bend = Array.from({ length: 9 }, (_, i) => SIDE + (i / 8) * TURN), ways = [0, ...bend, ...bend.map((d) => LONG - d).reverse(), LONG]; steel.tube(ways.map((d) => rail(d)[0]), RAIL.R, ZINC, 12);
  for (const d of [SIDE - 0.05, SIDE + TURN + 0.05, LONG / 2]) for (const e of d === LONG / 2 ? [d] : [d, LONG - d]) { const [p, n] = rail(e), g = new THREE.CylinderGeometry(0.0325, 0.0325, 0.08, 14); if (Math.abs(n.z) > 0.5) g.rotateZ(TAU / 4); else g.rotateX(TAU / 4); steel.add(g.translate(p.x, p.y, p.z), DULL); }
  for (const k of [0.07, 0.3, 0.415, 0.585, 0.7, 0.93]) { const [p, n] = rail(k * LONG), leg = (s: number) => A.copy(p).addScaledVector(n, s * 0.036).setY(-0.03).clone(); fine.tube([leg(1), ...Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * (TAU / 2); return p.clone().addScaledVector(n, 0.036 * Math.cos(a)).setY(p.y + 0.036 * Math.sin(a)); }), leg(-1)], 0.0055, DULL, 6); }
  { // one long cord around it, twice in every three meshes, that takes the lowest row of the netting along
    const turns = Math.round((LONG - 0.24) / (HOOKS / 1.5)), n = turns * 7; cords.tube(Array.from({ length: n + 1 }, (_, i) => { const [p, way] = rail(0.12 + (i / n) * (LONG - 0.24)), a = (i / 7) * TAU, c = Math.cos(a); return p.addScaledVector(way, c * (c > 0 ? 0.052 : 0.034)).setY(RAIL.Y + 0.033 * Math.sin(a)); }), 0.003, CORD, 4);
  }

  // ---- the hem of the netting behind posts and bar, and the hooks that hold it in the slot
  const hem = GH - 0.03, tall = Math.round((hem - 0.3) / HOOKS), wide = Math.round((2 * GW) / HOOKS) >> 1, hung = (k: number) => 0.096 - 0.004 * Math.cos(k * TAU / 2);      // k = hooks times two: between them it stands off a little
  { const post = (s: number) => [at(0.096, 0.05, s * GW), ...Array.from({ length: 2 * tall }, (_, k) => at(hung(k), 0.3 + (k * HOOKS) / 2, s * GW)), at(0.096, hem, s * GW)], beam = Array.from({ length: 4 * wide + 1 }, (_, k) => at(hung(k), hem, ((k - 2 * wide) * HOOKS) / 2)); cords.tube([...post(-1), ...beam.filter((p) => Math.abs(p.z) < GW - 0.05), ...post(1).reverse()], 0.005, CORD, 5); }
  for (let k = 0; k < tall; k++) for (const s of [-1, 1]) { const y = 0.3 + k * HOOKS; fine.add(new THREE.BoxGeometry(0.02, 0.013, 0.011).translate(0.078, y, s * GW), PLASTIC); fine.add(new THREE.TorusGeometry(0.0095, 0.003, 5, 8).rotateX(TAU / 4).translate(0.094, y, s * GW), PLASTIC); }
  for (let k = 1 - wide; k < wide; k++) { const z = k * HOOKS; fine.add(new THREE.BoxGeometry(0.02, 0.011, 0.013).translate(0.078, GH, z), PLASTIC); fine.add(new THREE.BoxGeometry(0.006, 0.03, 0.013).translate(0.087, GH - 0.0125, z), PLASTIC); fine.add(new THREE.TorusGeometry(0.0095, 0.003, 5, 8).translate(0.094, hem, z), PLASTIC); }

  // ---- the poles behind the goal and what they hold
  for (const s of [-1, 1]) {
    const { X, R, TOP, EYE, CLEAT } = POLE, Z = s * POLE.Z, d = at(tx - X, 0, s * (GW - POLE.Z)).normalize(), e = at(0, 0, 0).crossVectors(UP, d), by = (off: number, y: number) => at(X + d.x * off, y, Z + d.z * off), right: Tug = s < 0 ? [1, 0] : [0, 1], turn = Math.atan2(-d.z, d.x);
    steel.turned([[R, -0.04], [R, TOP], [0.041, TOP], [0.041, TOP + 0.026], [0.032, TOP + 0.05], [0.014, TOP + 0.061], [0, TOP + 0.063]], X, Z, ZINC, 18);
    steel.turned([[0.052, -0.04], [0.052, 0.17], [0.046, 0.186], [R, 0.188]], X, Z, DULL, 18); steel.turned([[0.105, -0.01], [0.105, 0.006], [0.092, 0.012], [0.052, 0.012]], X, Z, RUBBER);      // the sleeve it is put into, and its lid
    steel.turned([[R, EYE - 0.026], [0.0425, EYE - 0.022], [0.0425, EYE + 0.022], [R, EYE + 0.026]], X, Z, DULL, 18); const eye = by(0.06, EYE); steel.add(new THREE.TorusGeometry(0.017, 0.0045, 6, 12).rotateY(turn).translate(eye.x, eye.y, eye.z), ZINC);
    fine.add(new THREE.BoxGeometry(0.024, 0.055, 0.016).rotateY(turn).translate(by(0.043, 0).x, CLEAT, by(0.043, 0).z), DULL); fine.tube([by(0.062, CLEAT - 0.066), by(0.055, CLEAT - 0.045), by(0.055, CLEAT + 0.045), by(0.062, CLEAT + 0.066)], 0.006, DULL, 6);
    // the stay from the corner of the netting to the eye, down the pole, crosswise around the cleat, and what is left of it hangs there in a coil
    const corner = at(tx, ty, s * GW), tied = by(0.076, EYE), N = 14; cords.tube(Array.from({ length: N + 1 }, (_, i) => { const t = i / N, p = corner.clone().lerp(tied, t); p.y -= 0.03 * Math.sin((t * TAU) / 2); return p; }), 0.0042, STAY, 5, (i) => [right[0] * (1 - i / N), right[1] * (1 - i / N)]);
    const knot = (p: THREE.Vector3, tug: Tug) => cords.add(new THREE.SphereGeometry(0.0105, 8, 6).scale(1.5, 1, 1).rotateY(turn).translate(p.x, p.y, p.z), STAY, 0.0105, tug); knot(corner.clone().addScaledVector(d, -0.036), right); knot(by(0.092, EYE - 0.001), LOOSE);
    const ring = corner.clone().addScaledVector(d, -0.013); cords.add(new THREE.TorusGeometry(0.0145, 0.0038, 5, 12).rotateY(turn).translate(ring.x, ring.y, ring.z), ZINC, 0.0038, right);
    cords.tube([by(0.062, EYE - 0.014), by(0.053, EYE - 0.2), by(0.05, CLEAT + 0.3), by(0.058, CLEAT + 0.05)], 0.0042, STAY, 5);
    const loop = (n: number, off: number, y: number, w: number, h: number, twice: number) => cords.tube(Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * TAU; return by(off, y + h * Math.cos(a)).addScaledVector(e, w * Math.sin(twice * a)); }), 0.0042, STAY, 5);
    for (const k of [0, 1]) loop(18, 0.061 + 0.006 * k, CLEAT, 0.017 + 0.003 * k, 0.05, 2); for (const k of [0, 1, 2]) loop(14, 0.05 + 0.007 * k, CLEAT - 0.17 - 0.008 * k, 0.034 + 0.005 * k, 0.115, 1);
  }
  return { white: white.geometry(), steel: steel.geometry(), fine: fine.geometry(), cords: cords.geometry(true), feet: feet() };
}

/** Where something stands on the grass less of the sky gets there: a soft rim around it and no more. One flat patch for each */
function feet() {
  const pos: number[] = [], foot: number[] = [], soft: number[] = [], index: number[] = [];
  /** middle, half its length to the back or to the side, radius, how far the rim reaches, how dark it is right beside it */
  const under = (x: number, z: number, back: number, side: number, r: number, reach: number, dark: number) => { const q = pos.length / 3, L = Math.max(back, side), w = r + reach; for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const a = u * (L + w), b = v * w; pos.push(x + (side ? b : a), 0.016, z + (side ? a : b)); foot.push(a, b, L, dark); soft.push(r, reach); } index.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); };
  for (const s of [-1, 1]) { under(0, s * GW, 0, 0, POST, 0.18, 0.32); under(POLE.X, s * POLE.Z, 0, 0, 0.052, 0.13, 0.28); under((GD + 0.1) / 2, s * (GW + RAIL.OUT), (GD - 0.1) / 2, 0, 0.018, 0.1, 0.22); } under(GD + RAIL.OUT, 0, 0, GW - 0.06, 0.018, 0.1, 0.22);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('foot', new THREE.Float32BufferAttribute(foot, 4)); g.setAttribute('soft', new THREE.Float32BufferAttribute(soft, 2)); g.setIndex(index); return g;
}

/** Powder-coated aluminium. Down where the boots are, a season of wet grass has left its breath on it */
function painted() {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.36, clearcoat: 0.45, clearcoatRoughness: 0.22 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <color_fragment>', `#include <color_fragment>
      { float low = exp(-7. * max(vAt.y, 0.)), blot = .5 + .25 * sin(vAt.y * 47. + 3. * sin(vAt.z * 90.) + 2. * sin(vAt.x * 75.)) + .25 * sin(vAt.y * 113. + vAt.x * 60.); diffuseColor.rgb *= mix(vec3(1.), vec3(.66, .70, .52), low * blot * .75); }`);
  };
  return m;
}

/** Rope. One finer than a pixel stays a pixel wide and pales instead, like the threads of the netting: nothing breaks up in the distance. `tug` = how far the upper corners of the netting are from their place, `uH` = lines of the picture */
function roped(tug: THREE.Vector3[], uH: THREE.IUniform<number>) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, transparent: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTug = { value: tug }; s.uniforms.uH = uH;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float thick; attribute vec2 tug; uniform vec3 uTug[2]; uniform float uH; varying float vPale;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { float px = 2. * max(-(modelViewMatrix * vec4(position, 1.)).z, 0.) / (projectionMatrix[1][1] * uH), wide = max(thick, .55 * px); vPale = pow(thick / wide, .6); transformed += objectNormal * (wide - thick) + uTug[0] * tug.x + uTug[1] * tug.y; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPale;').replace('#include <map_fragment>', 'diffuseColor.a *= vPale;');
  };
  return m;
}

let built: (ReturnType<typeof build> & { paint: THREE.Material; metal: THREE.Material; rim: THREE.Material }) | null = null;
/** Everything of a goal but its netting, ready to be put into its group. `pulled` is asked right before the ropes are drawn: it writes into `tug` how far the two upper corners of the netting are from their place, that with z < 0 first */
export function woodwork(tie: readonly [number, number], tug: THREE.Vector3[], pulled: () => void): THREE.Object3D[] {
  const { white, steel, fine, cords, feet: soft, paint, metal, rim } = (built ??= {
    ...build(tie), paint: painted(), metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.5 }),
    rim: new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2,
      vertexShader: 'attribute vec4 foot; attribute vec2 soft; varying vec4 vFoot; varying vec2 vSoft; void main(){ vFoot = foot; vSoft = soft; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec4 vFoot; varying vec2 vSoft; void main(){ float d = length(vec2(max(abs(vFoot.x) - vFoot.z, 0.), vFoot.y)), k = clamp(1. - (d - vSoft.x) / vSoft.y, 0., 1.); gl_FragColor = vec4(0., 0., 0., vFoot.w * k * k); }',
    }),
  });
  const mesh = (name: string, g: THREE.BufferGeometry, m: THREE.Material, solid: boolean) => { const o = new THREE.Mesh(g, m); o.name = name; o.castShadow = o.receiveShadow = solid; return o; }, small = mesh('fine', fine, metal, false); small.receiveShadow = true;
  const uH = { value: 1080 }, ropes = mesh('ropes', cords, roped(tug, uH), false), ground = mesh('feet', soft, rim, false); ground.renderOrder = 1; ropes.renderOrder = 1.5; ropes.receiveShadow = true;      // both before the netting, which is 2
  ropes.onBeforeRender = (r) => { uH.value = r.getCurrentViewport(VIEW).w; pulled(); };
  return [mesh('frame', white, paint, true), mesh('steel', steel, metal, true), new THREE.LOD().addLevel(small, 0).addLevel(new THREE.Object3D(), FINE, 0.05), ground, ropes];
}
