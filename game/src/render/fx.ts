import * as THREE from 'three';
import { clamp, clamp01, damp, lerp, smooth } from '../core/math.ts';
import { F } from '../game/field.ts';
import { airU } from './daylight.ts';
import type { Quality } from './post.ts';

const SOFT = `
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }`;
const OUT = `
#include <tonemapping_fragment>
#include <colorspace_fragment>`;

/** ring buffer of camera facing particles */
class Sprites {
  mesh: THREE.Mesh; private i = 0; private a: Record<string, THREE.InstancedBufferAttribute> = {}; u = { uTime: { value: 0 }, /** what the hour does to everything in the air that has no light of its own */ uAir: airU.uAir };
  private dirty = new Set<string>();
  constructor(scene: THREE.Scene, private n: number, frag: string, blending: THREE.Blending, order: number) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [k, c] of [['p0', 4], ['v0', 4], ['cl', 4], ['sz', 4]] as [string, number][]) { this.a[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * c), c); this.a[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, this.a[k]); }
    for (let i = 0; i < n; i++) this.a.p0.array[i * 4 + 3] = -1e3;
    g.instanceCount = n;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending, premultipliedAlpha: blending === THREE.NormalBlending,
      // p0.w birth, v0.w drag, sz = (start, end, life, gravity)
      vertexShader: `attribute vec4 p0, v0, cl, sz; uniform float uTime; varying vec2 vU; varying vec4 vC; varying float vA, vS;
        void main(){ float t = uTime - p0.w, l = t / sz.z; vU = position.xy; vC = cl; vA = l; vS = p0.w * 7.31 + p0.x;
          if (l < 0. || l > 1.) { gl_Position = vec4(2., 2., 2., 0.); return; }
          float k = v0.w; vec3 q = p0.xyz + v0.xyz * (k > .01 ? (1. - exp(-k * t)) / k : t); q.y -= .5 * sz.w * t * t; q.y = max(q.y, .02);
          float s = mix(sz.x, sz.y, 1. - pow(1. - l, 2.)); vec4 mv = viewMatrix * vec4(q, 1.); float r = vS * 3. + t * (fract(vS) - .5) * 2.; mv.xy += mat2(cos(r), sin(r), -sin(r), cos(r)) * position.xy * s; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec2 vU; varying vec4 vC; varying float vA, vS; uniform vec3 uAir;${SOFT}
        void main(){ float r = length(vU); ${frag} ${OUT} }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; scene.add(this.mesh);
  }
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, c: THREE.Color, a: number, s0: number, s1: number, life: number, grav = 0, drag = 0) {
    const i = this.i; this.i = (i + 1) % this.n;
    this.a.p0.setXYZW(i, x, y, z, this.u.uTime.value); this.a.v0.setXYZW(i, vx, vy, vz, drag); this.a.cl.setXYZW(i, c.r, c.g, c.b, a); this.a.sz.setXYZW(i, s0, s1, life, grav);
    this.dirty.add('x');
  }
  clear() { for (let i = 0; i < this.n; i++) this.a.p0.array[i * 4 + 3] = -1e3; this.dirty.add('x'); }
  flush() { if (this.dirty.size) { for (const k in this.a) this.a[k].needsUpdate = true; this.dirty.clear(); } }
}

const R = () => Math.random() - 0.5;
const C = (s: string, k = 1) => new THREE.Color(s).multiplyScalar(k);

// ------------------------------------------------------------------ a struck ball: what it leaves in the air, and the knock when something meets it
/** an ordinary shot, one that was let go in the green, one with a full storm meter */
export type Flight = 'plain' | 'fine' | 'storm';
/** its colour, also over snow, where white would not be seen; how dense it is, how many seconds of the flight it shows and how many metres at most. None of them is bright enough to bloom: it is air, not a light */
const WAKES: Record<Flight, { air: THREE.Color; snow: THREE.Color; much: number; secs: number; most: number }> = {
  plain: { air: C('#eef5ff', 0.9), snow: C('#6f8bb0', 0.8), much: 0.42, secs: 0.07, most: 2.1 },
  fine: { air: C('#8dffb2', 0.95), snow: C('#2fae68', 0.9), much: 0.6, secs: 0.078, most: 2.5 },
  storm: { air: C('#ffab5c'), snow: C('#f0803a', 0.9), much: 0.68, secs: 0.085, most: 3 },
};
/** m/s: slower than the first nothing is seen (that is a pass), from the second on all of it */
const SLOW = 17, FAST = 28;
/** cross-sections of the ribbon, points of the way behind the ball that are remembered and how far apart they are, metres */
const ROWS = 22, POINTS = 48, STEP = 0.08;
/** how the threads wind round the way, radians per metre: straight on, and what a full banana adds; that bends by so much per metre */
const WIND = 2.6, SWERVE = 3.4, BANANA = 0.015;
/** m/s: weight, air, swerve and turf change how it flies by up to FREE a second. More than that, and JOLT on top, is something it has met */
const FREE = 30, JOLT = 1.2;
/** a replay measures the pace between pictures that were not taken at even intervals: up to so many times faster or slower says nothing, only the way it goes does */
const UNEVEN = 2.5;
/** where the drawn ball is and its radius: nothing in here is ever painted over it or over its edge */
const ballU = () => ({ uBall: { value: new THREE.Vector3() }, uSize: { value: F.BALL } });
type BallU = ReturnType<typeof ballU>;
/** how far the point v (as the lens sees it) lies beside the middle of the ball, in radii of the ball; then 0 where it lies in front of the ball or its edge */
const CLEAR = `uniform vec3 uBall; uniform float uSize;
float beside(vec3 v){ return length(cross(normalize(v), (viewMatrix * vec4(uBall, 1.)).xyz)) / uSize; }
float clearOf(vec3 v){ return smoothstep(1.04, 1.5, beside(v)); }`;
/** 0..1: how near the look from the lens c along v comes to the lamps under the roof. What falls through that line hands their light on to the eye, anywhere else it hardly shows */
const LAMPS = `uniform float uLamp;
float lamps(vec3 v, vec3 c){ vec2 t = (vec2(68.6, 49.6) - c.xz * sign(v.xz)) / max(abs(v.xz), .001); float h = (c.y + v.y * max(min(t.x, t.y), 1.) - 34.) / 16.; return exp(-h * h) * uLamp; }`;
/** metres: the block of air that is full of rain, and how far in front of the lens its middle is */
const BLOCK = 'vec3(46., 20., 46.)', AHEAD = 18;
/** only to ask the renderer */
const VIEW = new THREE.Vector4();

/** one stretch of disturbed air: two thin threads round a faint core. They stay where they are while the ball flies on, open up and fall apart */
class Ribbon {
  mesh: THREE.Mesh; at = new THREE.BufferAttribute(new Float32Array(ROWS * 6), 3).setUsage(THREE.DynamicDrawUsage); /** share of the length, side, turn of the threads, 0 = the lens looks along it */ a = new THREE.BufferAttribute(new Float32Array(ROWS * 8), 4).setUsage(THREE.DynamicDrawUsage);
  u: BallU & { uCol: { value: THREE.Color }; uOn: { value: number }; uGone: { value: number }; uAir: { value: THREE.Color } };
  constructor(scene: THREE.Scene, near: BallU) {
    this.u = { ...near, uCol: { value: new THREE.Color() }, uOn: { value: 0 }, uGone: { value: 0 }, uAir: airU.uAir };
    const g = new THREE.BufferGeometry(), ix: number[] = []; for (let b = 0; b < ROWS * 2 - 2; b += 2) ix.push(b, b + 1, b + 3, b, b + 3, b + 2); g.setAttribute('position', this.at); g.setAttribute('a', this.a); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NormalBlending, premultipliedAlpha: true,
      vertexShader: 'attribute vec4 a; varying vec4 vA; varying vec3 vV; void main(){ vA = a; vec4 v = viewMatrix * vec4(position, 1.); vV = v.xyz; gl_Position = projectionMatrix * v; }',
      fragmentShader: `varying vec4 vA; varying vec3 vV; uniform vec3 uCol, uAir; uniform float uOn, uGone;${SOFT}${CLEAR}
        void main(){ float u = clamp(vA.x, 0., 1.), y = vA.y, open = .16 + .56 * u, thin = max(.24 - .10 * u, 1.2 * fwidth(y));
          float core = 1. - min(y * y, 1.), one = smoothstep(thin, 0., abs(y - open * sin(vA.z))), two = smoothstep(thin, 0., abs(y + open * sin(vA.z + .9)));
          float left = smoothstep(u + uGone - .45, u + uGone + .10, n(vec2(vA.z * 2.3, y * 1.6 + 5.)) + .15);
          float a = max(core * core * .42 * (1. - u), max(one, two * .7)) * left * pow(1. - u, 1.2) * smoothstep(0., .10, u) * vA.w * uOn * clearOf(vV);
          if (a < .004) discard; gl_FragColor = vec4(uCol * uAir * a, a); ${OUT} }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false; scene.add(this.mesh);
  }
  set on(v: number) { this.u.uOn.value = v; this.mesh.visible = v > 0.02; }
  get on() { return this.u.uOn.value; }
}

/** The air behind a hard shot. It follows the way the ball has really come, however many pictures a second there are and however slow the time runs; its length is a matter of speed. Whatever meets the ball ends it there and then, be it only fingertips or the turf: that stretch stays behind and is gone in a fifth of a second, and what flies on has to be fast enough for one of its own. It never reaches back beyond the last contact, the boot that has struck it included */
class Wake {
  near = ballU(); /** how fast it was a moment ago, m/s: that is what a contact has to show for */ pace = 0; /** metres since the last picture, and which way */ flown = 0; went = new THREE.Vector3(); /** 0..1, by speed */ on = 0; kind: Flight = 'plain'; /** how it flew in the last picture, m/s; nothing = somebody had it */ was = new THREE.Vector3();
  private live: Ribbon; private gone: Ribbon; private metres = 0; private turn = 0; /** -1..1, how much it bends and to which side; hand = round which side the threads wind */ private falso = 0; private hand = 1;
  /** x, y, z, metres and turn of the last points, the newest one before `head` */ private way = new Float32Array(POINTS * 5); private head = 0; private n = 0; private rows = new Float32Array(ROWS * 4);
  constructor(scene: THREE.Scene) { this.live = new Ribbon(scene, this.near); this.gone = new Ribbon(scene, this.near); }
  /** at, size = the ball as it is drawn; v = how it flies, null = somebody has it, or it lies still; told = v is only measured from picture to picture */
  step(at: THREE.Vector3, size: number, v: THREE.Vector3 | null, kind: Flight, snowy: boolean, dt: number, eye: THREE.Vector3, told: boolean) {
    const { near, was } = this, speed = v ? v.length() : 0; this.flown = this.n ? this.went.subVectors(at, near.uBall.value).length() : 0; near.uBall.value.copy(at); near.uSize.value = size;
    const blank = told && this.n > 0 && this.flown < 0.01; // the same picture twice says nothing about how it flies
    if (this.flown > 1.2 + speed * 0.15) this.lift(); // it was put somewhere else
    else if (!blank && this.met(v, speed, dt, told)) this.part();
    if (v && speed > 1 && (this.flown > 0.01 || !this.n)) this.follow(v, speed); if (!blank) { if (v) was.copy(v); else was.set(0, 0, 0); } this.pace = speed > this.pace ? speed : damp(this.pace, speed, 14, dt);
    this.metres += this.flown; if (!this.n || this.metres - this.way[this.point(0) + 3] >= STEP) { this.way.set([at.x, at.y, at.z, this.metres, this.turn], this.head * 5); this.head = (this.head + 1) % POINTS; this.n = Math.min(POINTS, this.n + 1); }
    if (this.on < 0.05) this.kind = kind; // one flight, one colour
    const W = WAKES[this.kind], fast = told ? this.pace : speed /* the steadier of the two */, long = Math.min(fast * W.secs, W.most, this.metres - this.way[this.point(this.n - 1) + 3]); this.on = damp(this.on, smooth(SLOW, FAST, fast), 16, dt);
    this.live.on = long > size * 1.6 ? this.on * W.much : 0; if (this.live.mesh.visible) { this.live.u.uCol.value.copy(snowy ? W.snow : W.air); this.lay(at, size, long, eye); }
    const { gone } = this; if (gone.mesh.visible) { gone.on = damp(gone.on, 0, 18, dt); gone.u.uGone.value += dt * 4; }
  }
  /** nothing is left of it, for a cut to another place or time */
  reset() { this.lift(); this.gone.on = 0; }
  /** has anything met it since the last picture? */
  private met(v: THREE.Vector3 | null, speed: number, dt: number, told: boolean) {
    const { was } = this, old = was.length(); if (!v) return old > JOLT; const k = told && speed > 0 ? clamp(old / speed, 1 / UNEVEN, UNEVEN) : 1;
    return Math.hypot(v.x * k - was.x, v.y * k - was.y, v.z * k - was.z) > JOLT + FREE * dt;
  }
  private lift() { this.n = this.metres = this.turn = this.falso = this.on = this.pace = this.flown = 0; this.live.on = 0; }
  /** the stretch up to here is over; the thicker one of two that fade at once is the one that is seen */
  private part() { const { live, gone } = this; if (live.on > gone.on) { this.live = gone; this.gone = live; live.u.uGone.value = 0; } this.lift(); }
  /** offset in `way` of the i-th point back */
  private point(i: number) { return ((this.head - 1 - i + POINTS * 2) % POINTS) * 5; }
  /** which way it bends, and the threads wind on with it */
  private follow(v: THREE.Vector3, speed: number) {
    const { was, flown } = this; if (flown > 0) { const bend = clamp((was.z * v.x - was.x * v.z) / (speed * was.length() || 1) / flown / BANANA, -1, 1); this.falso += (bend - this.falso) * (1 - Math.exp(-flown * 1.2)); if (Math.abs(this.falso) > 0.15) this.hand = Math.sign(this.falso); }
    this.turn += this.hand * flown * (WIND + SWERVE * Math.abs(this.falso));
  }
  /** the ribbon over the last `long` metres. It begins behind the ball and is never as wide */
  private lay(at: THREE.Vector3, size: number, long: number, eye: THREE.Vector3) {
    const { way, rows } = this, P = this.live.at.array as Float32Array, A = this.live.a.array as Float32Array, back = (j: number) => this.metres - way[this.point(j) + 3], from = size * 1.05; let j = 0, sx = 0, sy = 1, sz = 0;
    for (let i = 0; i < ROWS; i++) {
      const m = lerp(from, long, i / (ROWS - 1)); while (j < this.n - 1 && back(j) < m) j++; const o = this.point(j), q = this.point(j - 1), lo = j ? back(j - 1) : 0, f = clamp01((m - lo) / Math.max(back(j) - lo, 1e-5));
      rows[i * 4] = lerp(j ? way[q] : at.x, way[o], f); rows[i * 4 + 1] = lerp(j ? way[q + 1] : at.y, way[o + 1], f); rows[i * 4 + 2] = lerp(j ? way[q + 2] : at.z, way[o + 2], f); rows[i * 4 + 3] = lerp(j ? way[q + 4] : this.turn, way[o + 4], f);
    }
    for (let i = 0; i < ROWS; i++) {
      const r = i * 4, a = Math.max(0, i - 1) * 4, b = Math.min(ROWS - 1, i + 1) * 4, x = rows[r], y = rows[r + 1], z = rows[r + 2], dx = rows[a] - rows[b], dy = rows[a + 1] - rows[b + 1], dz = rows[a + 2] - rows[b + 2], ex = eye.x - x, ey = eye.y - y, ez = eye.z - z;
      // flat to the lens. Seen from right behind there is no such side any more: the one of the row before serves, and it fades
      const cx = dy * ez - dz * ey, cy = dz * ex - dx * ez, cz = dx * ey - dy * ex, l = Math.hypot(cx, cy, cz), sin = l / (Math.hypot(dx, dy, dz) * Math.hypot(ex, ey, ez) || 1); if (sin > 0.02) { sx = cx / l; sy = cy / l; sz = cz / l; }
      const u = i / (ROWS - 1), w = size * (0.5 + 0.34 * u), see = smooth(0.05, 0.22, sin); P.set([x + sx * w, y + sy * w, z + sz * w, x - sx * w, y - sy * w, z - sz * w], i * 6); A.set([u, 1, rows[r + 3], see, u, -1, rows[r + 3], see], i * 8);
    }
    this.live.at.needsUpdate = this.live.a.needsUpdate = true;
  }
}

/** The knock: a thin broken ring that jumps off the ball and is gone, larger from far away and smaller close up, so that it is as clear in both */
class Knock {
  static LIFE = 0.16; mesh: THREE.Mesh; private from = -9; u: BallU & Record<'uAt' | 'uCol' | 'uAir' | 'uR' | 'uGrow' | 'uAge' | 'uOn', THREE.IUniform>;
  constructor(scene: THREE.Scene, near: BallU) {
    this.u = { ...near, uAt: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color() }, uAir: airU.uAir, uR: { value: 0.2 }, uGrow: { value: 0 }, uAge: { value: 0 }, uOn: { value: 0 } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.NormalBlending, premultipliedAlpha: true,
      vertexShader: `varying vec2 vU; varying vec3 vV; uniform vec3 uAt; uniform float uR, uGrow, uAge;
        void main(){ vec4 v = viewMatrix * vec4(uAt, 1.); float r = uR + uGrow * clamp(-v.z / 15., .45, 1.25) * (1. - pow(1. - uAge, 2.2)); vU = position.xy * 1.25; v.xy += vU * r; vV = v.xyz; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `varying vec2 vU; varying vec3 vV; uniform vec3 uCol, uAir, uAt; uniform float uAge, uOn;${SOFT}${CLEAR}
        void main(){ float r = length(vU), w = max(mix(.16, .06, uAge), 1.3 * fwidth(r)), rim = smoothstep(w, 0., abs(r - 1.)), gap = smoothstep(uAge * .55, uAge * .55 + .3, n(vU / max(r, .01) * 2.3 + uAt.xz * 3.));
          float a = rim * gap * pow(1. - uAge, 1.5) * uOn * clearOf(vV); if (a < .004) discard; gl_FragColor = vec4(uCol * uAir * a, a); ${OUT} }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; this.mesh.visible = false; scene.add(this.mesh);
  }
  /** k = 0..1, how hard */
  hit(at: THREE.Vector3, k: number, col: THREE.Color, t: number) { const { u } = this; u.uAt.value.copy(at); u.uCol.value.copy(col); u.uR.value = u.uSize.value * 1.3; u.uGrow.value = 0.24 + 0.5 * k; u.uOn.value = 0.2 + 0.5 * k; u.uAge.value = 0; this.from = t; this.mesh.visible = true; }
  step(t: number) { const age = (t - this.from) / Knock.LIFE; this.mesh.visible = age >= 0 && age < 1; this.u.uAge.value = clamp01(age); }
}
/** what flies off, and the colour of the ring: dry, rain, snow, storm */
const BITS = { pale: C('#f1f4f8', 0.9), drop: C('#b6cfdf'), flake: C('#eef4ff', 0.8), blade: C('#3f8a30', 0.8), /** the pale underside of a blade that turns over in the light, dry earth and wet */ glint: C('#dfe9a0', 1.05), earth: C('#463220', 0.85), mud: C('#2e2013', 0.9), ember: C('#ff8a3a', 1.7) }, RINGS = { dry: C('#ffffff', 0.9), wet: C('#cfe2ee', 0.95), snow: C('#8ba4c6', 0.8), storm: C('#ffb066') };

/** Bits that men who meet can throw up at once, and how many of them come back a second: however many fight at the same time, it never becomes a fountain. CALM = the share that is left right beside the ball, where nothing may hide it; m from it at which all of them fly, and closer than MIST no haze rises */
const LOOSE = { MOST: 44, BACK: 34, CALM: 0.35, FAR: 1.8, MIST: 1.2 };

/** shape: 0 = circle, 1 = diamond with a corner in front */
const ringU = (shape: 0 | 1) => ({ uCol: { value: C('#ffd21f') }, uCharge: { value: 0 }, uSweet: { value: new THREE.Vector2(2, 2) }, uA: { value: 1 }, uShape: { value: shape } });

export class Fx {
  smoke: Sprites; spark: Sprites; clod: Sprites;
  private confetti: THREE.Mesh; private cu = { uTime: { value: 0 }, uT0: { value: -100 }, uCam: { value: new THREE.Vector3() }, uA: { value: C('#c5081c') }, uB: { value: C('#ffffff') }, uD: { value: C('#ffb81c') } };
  private wake: Wake; private knock: Knock; /** metres since the last bit came off the ball */ private shed = 0; /** share of the small bits that this quality shows */ private share: number;
  private rain: THREE.Mesh; ru = { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uAir: airU.uAir, uLamp: airU.uLamp, /** middle of the block of rain */ uMid: { value: new THREE.Vector3() }, /** lines of the picture it is drawn into */ uH: { value: 1080 } };
  /** under the men who are played: a circle for the first person, a diamond for the second */ private rings: { mesh: THREE.Mesh; u: ReturnType<typeof ringU> }[]; target: THREE.Mesh; targetU = { uTime: { value: 0 }, uCol: { value: C('#ffffff') }, uA: { value: 0 } };
  flares: { x: number; y: number; z: number; c: THREE.Color; on: number }[] = []; /** false = they are out and wait: a replay shows the time before the goal they were lit for */ lit = true;
  private flareAcc = 0;
  t = 0;
  constructor(private scene: THREE.Scene, q: Quality) {
    this.smoke = new Sprites(scene, 1200, `vec2 q = vU * 1.25 + vS; q += .45 * vec2(n(q * 1.3 + vA * .8), n(q * 1.3 + 9. - vA * .6)); float f = n(q * 1.8) * .52 + n(q * 4.1 + 7.) * .30 + n(q * 8.7 + 3.) * .18, e = mix(.12, .80, vA); float a = smoothstep(e, e + .42, f * .95 + (1. - r) * .75 - .12) * smoothstep(1., .72, r); a *= smoothstep(0., .08, vA) * pow(clamp(1. - vA, 0., 1.), .8) * vC.a; if (a < .003) discard; gl_FragColor = vec4(vC.rgb * uAir * a * (.62 + .85 * smoothstep(.25, .8, f)), a);`, THREE.NormalBlending, 7);
    this.spark = new Sprites(scene, 700, `float a = pow(max(0., 1. - r), 2.2) * pow(clamp(1. - vA, 0., 1.), 1.4) * vC.a; gl_FragColor = vec4(vC.rgb * a, a);`, THREE.AdditiveBlending, 8);
    this.clod = new Sprites(scene, 600, `r = length(vU * vec2(1. + 2.4 * step(.45, fract(vS * 5.3)), 1.)); /* half of them crumbs, half cut blades */ if (r > .55 + .45 * n(vU * 2.5 + vS * 9.)) discard; float a = smoothstep(1., .8, vA) * vC.a; gl_FragColor = vec4(vC.rgb * uAir * a * (.6 + .5 * vU.y), a);`, THREE.NormalBlending, 4);
    // ---- confetti: fully GPU driven
    const N = q === 'low' ? 1500 : 5200, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const s = new Float32Array(N * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random(); g.setAttribute('s', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = N;
    this.confetti = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.cu, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 s; uniform float uTime, uT0; uniform vec3 uCam, uA, uB, uD; varying vec3 vC; varying float vL;
        void main(){ float t = uTime - uT0 - s.w * 2.2; if (t < 0. || t > 11.) { gl_Position = vec4(2., 2., 2., 0.); return; }
          vec3 o = uCam + vec3((s.x - .5) * 44., 0., (s.y - .5) * 34.); float top = 17. + s.z * 9.; float fall = 2.1 + s.w * 1.1; float y = top * (1. - exp(-t * 3.)) * step(t, 0.) + top - fall * t; y = max(y, .03);
          float air = step(.04, y); o.x += sin(t * 1.4 + s.z * 30.) * .9 + t * .35; o.z += cos(t * 1.1 + s.x * 30.) * .7; o.y = y;
          float a = (t * (4. + s.x * 7.) + s.y * 6.28) * air, b = (t * (3. + s.y * 6.) + s.x * 6.28) * air; vec3 p = position * vec3(.034, .052, 1.) * (1. + s.z * .5);
          p.yz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.yz; p.xy = mat2(cos(b), sin(b), -sin(b), cos(b)) * p.xy; if (air < .5) p = vec3(p.x, 0., position.y * .05);
          vL = .55 + .9 * abs(cos(a) * cos(b)); vC = s.z < .45 ? uA : s.z < .8 ? uB : uD; gl_Position = projectionMatrix * viewMatrix * vec4(o + p, 1.); }`,
      fragmentShader: `varying vec3 vC; varying float vL; void main(){ gl_FragColor = vec4(vC * vL, 1.); ${OUT} }`,
    })); this.confetti.frustumCulled = false; this.confetti.visible = false; scene.add(this.confetti);
    // ---- the ball in flight
    this.wake = new Wake(scene); this.knock = new Knock(scene, this.wake.near); this.share = { low: 0.45, medium: 0.75, high: 1 }[q];
    // ---- rain: every drop is as wide as it is. Close to the lens it is out of focus, broad and faint; further away it is thinner than a pixel and gives only its share of one, so that the rain has depth. The block of it lies ahead of the lens, all the way to the match
    const less = q === 'low' ? 0.35 : q === 'medium' ? 0.68 : 1, seeds = (n: number) => new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, Math.random), 3), near = this.wake.near, rn = Math.round(7400 * less);
    const rg = new THREE.InstancedBufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); rg.setIndex([0, 1, 2, 0, 2, 3]); rg.setAttribute('s', new THREE.InstancedBufferAttribute(seeds(rn).array, 3)); rg.instanceCount = rn;
    this.rain = new THREE.Mesh(rg, new THREE.ShaderMaterial({ uniforms: { ...this.ru, ...near }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      // the wind swells and drops, and denser sheets of rain drift over the pitch
      vertexShader: `attribute vec3 s; uniform float uTime, uH; uniform vec3 uCam, uMid; varying float vA, vX; varying vec3 vV; ${LAMPS}
        void main(){ const vec3 B = ${BLOCK}; float k = fract(s.x * 91. + s.z * 17.), e = position.y; vec3 fall = vec3(2.2 + 1.5 * sin(uTime * .4), -18. - 6. * k, 0.), p = s * B; p.y += fall.y * uTime; p.x += 2.2 * uTime - 3.75 * cos(uTime * .4); p = mod(p - uMid, B) - B * .5 + uMid;
          vec3 v = p - uCam; vec4 a = viewMatrix * vec4(p, 1.), b = viewMatrix * vec4(p - fall * (.020 + .007 * k), 1.); if (p.y < 0. || max(a.z, b.z) > -.3) { gl_Position = vec4(2., 2., 2., 0.); return; }
          vec4 q = mix(a, b, e); vec2 way = b.xy / b.z - a.xy / a.z, edge = abs(p.xz - uMid.xz); float px = uH * projectionMatrix[1][1] * .5 / -q.z /* pixels per metre there */, r = .0026 + .0012 * k, w = max(r + .008 * max(0., 1. + q.z / 8.), .6 / px);
          float sheet = .5 + .5 * sin(p.x * .19 + p.z * .31 - uTime * 2.1 + 1.7 * sin(p.z * .11 - p.x * .07 + uTime * .6));
          vA = r / w * (1. - .8 * e) * mix(.45, 1.3, sheet) * (.75 + 1.6 * lamps(v, uCam)) * smoothstep(.7, 3., length(v)) * smoothstep(23., 19., max(edge.x, edge.y));
          q.xy += vec2(-way.y, way.x) / max(length(way), 1e-5) * w * position.x; vX = position.x; vV = q.xyz; gl_Position = projectionMatrix * q; }`,
      fragmentShader: `uniform float uAmt; uniform vec3 uAir; varying float vA, vX; varying vec3 vV; ${CLEAR}
        void main(){ gl_FragColor = vec4(vec3(.64, .74, .9) * uAir * .35 * vA * (1. - vX * vX) * mix(.25, 1., smoothstep(1.2, 4., beside(vV))) * uAmt, 1.); ${OUT} }` })); this.rain.renderOrder = 9; this.rain.onBeforeRender = (r) => { this.ru.uH.value = r.getCurrentViewport(VIEW).w; };
    // ---- where the drops land: a glint that opens into a ring and is gone, somewhere else every time
    this.drops = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', seeds(Math.round(1300 * less))), new THREE.ShaderMaterial({ uniforms: this.su, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uTime, uPx; uniform vec3 uAt; varying float vA, vL; float h(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
        void main(){ float t = uTime * (1.4 + position.z) + position.x * 17., c = mod(floor(t), 997.) + position.y * 97.; vL = fract(t) * 4.; const float B = 40.; vec2 p = mod(vec2(h(c), h(c + 31.7)) * B - uAt.xz, B) - B * .5 + uAt.xz; vec4 v = viewMatrix * vec4(p.x, .03, p.y, 1.);
        gl_Position = projectionMatrix * v; float s = uPx * (.03 + .06 * vL) * projectionMatrix[1][1] / max(-v.z, .3) * .5; gl_PointSize = clamp(s, 1.6, 20.); vA = min(s / 1.6, 1.) * smoothstep(.5, 2., -v.z) * step(abs(p.x), 55.) * step(abs(p.y), 36.); if (vL > 1. || -v.z < .3) gl_Position = vec4(2., 2., 2., 0.); }`,
      fragmentShader: `uniform float uWater; varying float vA, vL; void main(){ vec2 q = gl_PointCoord * 2. - 1.; q.y *= 1.8; float r = length(q), a = (smoothstep(.34, .0, abs(r - .60)) * .8 + smoothstep(.5, .0, r) * (1. - vL)) * (1. - vL); gl_FragColor = vec4(vec3(.62, .80, .82) * a * vA * uWater * .13, 1.); ${OUT} }` })); this.drops.renderOrder = 3;
    // ---- snow: flakes glow in front of the lamps, and one that falls through the look at the ball lets it shine through
    this.snow = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', seeds(Math.round(6500 * less))), new THREE.ShaderMaterial({ uniforms: { ...this.su, ...near, uLamp: airU.uLamp }, transparent: true, depthWrite: false,
      vertexShader: `uniform float uTime, uPx; uniform vec3 uCam; varying float vA, vL; ${CLEAR}${LAMPS}
        void main(){ vec3 B = vec3(46., 20., 46.); vec3 q = position; vec3 p = q * B; p.y -= uTime * (1.5 + q.x * 1.1); p.x += uTime * .8 + sin(uTime * 1.1 + q.y * 40.) * .5; p.z += cos(uTime * .9 + q.x * 40.) * .5; p = mod(p - uCam, B) - B * .5 + uCam; vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; float s = uPx * (.022 + .022 * q.z) * projectionMatrix[1][1] / max(-v.z, .3) * .5; vA = clamp(s, .0, 1.) * smoothstep(1.2, 4., -v.z) * mix(.8, 1., smoothstep(-.12, .22, (p.y - uCam.y) / max(-v.z, .1))) * mix(.3, 1., smoothstep(1., 1.8, beside(v.xyz))); vL = 1. + .3 * lamps(p - uCam, uCam); gl_PointSize = clamp(s, 1., 18.); if (p.y < 0.) gl_Position = vec4(2., 2., 2., 0.); }`,
      fragmentShader: `uniform float uAmt; uniform vec3 uAir; varying float vA, vL; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float a = smoothstep(1., .25, dot(q, q)) * vA * uAmt * .85; gl_FragColor = vec4(vec3(.80, .86, .95) * uAir * vL, a); ${OUT} }` })); this.snow.renderOrder = 9;
    for (const m of [this.rain, this.drops, this.snow]) { m.frustumCulled = false; m.visible = false; scene.add(m); }
    // ---- active player marker + pass target
    const decal = (u: any, f: string, sz: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: f })); m.position.y = 0.025; m.renderOrder = 3; scene.add(m); return m; };
    this.rings = ([0, 1] as const).map((shape) => { const u = ringU(shape); return { u, mesh: decal(u, `varying vec2 vU; uniform vec3 uCol; uniform vec2 uSweet; uniform float uCharge, uA, uShape; void main(){ float r = mix(length(vU), (abs(vU.x) + abs(vU.y)) * .96, uShape), a = atan(vU.x, -vU.y); float w = fwidth(r);
        float base = smoothstep(.60 - w, .60, r) * smoothstep(.70 + w, .70, r); float glow = smoothstep(.25, .62, r) * smoothstep(.98, .70, r) * .28;
        float arrow = 0.; { vec2 p = vU; p.y += .84; float d = max(abs(p.x) * 1.0 + (-p.y) * .0 + p.y * 0. - (.10 + p.y) * .9, abs(p.y) - .10); arrow = smoothstep(.02, -.02, d); }
        float ch = step(abs(a) / 3.14159, uCharge) * smoothstep(.72, .74, r) * smoothstep(.92, .90, r); float q = abs(a) / 3.14159, zone = step(uSweet.x, q) * step(q, uSweet.y) * smoothstep(.72, .74, r) * smoothstep(.96, .94, r), in1 = step(uSweet.x, uCharge) * step(uCharge, uSweet.y); vec3 cc = mix(vec3(1., .85, .1), vec3(1., .12, .02), smoothstep(uSweet.y, uSweet.y + .08, uCharge)); cc = mix(cc, vec3(.35, 1., .45), in1);
        float al = max(max(max(base * .95, glow), max(ch, arrow)), zone * (.35 + .4 * in1)); vec3 c = mix(mix(uCol, vec3(.5, 1., .55), zone), cc, ch) * (1.2 + ch * (1.4 + in1 * 1.2)); gl_FragColor = vec4(c, al * uA); ${OUT} }`, shape ? 2.45 : 1.9) }; });
    this.target = decal(this.targetU, `varying vec2 vU; uniform vec3 uCol; uniform float uTime, uA; void main(){ float r = length(vU); float w = fwidth(r); float p = fract(uTime * 1.3); float q = smoothstep(.07, .0, abs(r - .35 - p * .55)) * (1. - p); float b = smoothstep(.30 - w, .30, r) * smoothstep(.38 + w, .38, r); gl_FragColor = vec4(uCol * 1.3, max(q, b) * uA * .85); ${OUT} }`, 1.7);
    this.spot = decal(this.spotU, 'varying vec2 vU; uniform float uA; void main(){ float r = clamp(1. - dot(vU, vU), 0., 1.); gl_FragColor = vec4(.004, .010, .004, r * sqrt(r) * uA); }', 2); this.spot.renderOrder = 2; this.spot.visible = false;
  }
  private spot: THREE.Mesh; private spotU = { uA: { value: 0 } };
  /** the ball's shadow straight under it: on the grass it holds the ball down, in the air it tells where and how high it is. r = drawn radius, faint 0..1 = how small it has become */
  setSpot(on: boolean, x = 0, h = 0, z = 0, r = 0, faint = 0) { const m = this.spot; m.visible = on; if (!on) return; const s = r * (1.9 + Math.min(h, 5) * 0.4); m.position.x = x; m.position.z = z; m.scale.set(s, 1, s); this.spotU.uA.value = (0.3 + 0.42 * faint) / (1 + h * 0.3); }
  /** the line of the second last defender drawn on the turf: a glowing stripe, a curtain of light above it, red ground beyond */
  private lawU = { uA: { value: 0 }, uW: { value: 0 }, uTime: this.ru.uTime }; private law: THREE.Group | null = null;
  setLaw(a: number, x = 0, dir = 1, w = 0) {
    if (!this.law) {
      const g = (this.law = new THREE.Group()), V = 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', M = (f: string) => new THREE.ShaderMaterial({ uniforms: this.lawU, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, vertexShader: V, fragmentShader: 'varying vec2 vU; uniform float uA, uW, uTime; ' + f });
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 64).rotateX(-Math.PI / 2).translate(3, 0.03, 0), M(`void main(){ float x = vU.x * 6., l = smoothstep(.10 + fwidth(x), .10, x), z = step(x, uW) * smoothstep(0., .02, uW), h = smoothstep(.42, .5, abs(fract((x + vU.y * 64.) * 1.1) - .5)); gl_FragColor = vec4(mix(vec3(1., .10, .06), vec3(.35, 1.9, 2.2), l), uA * max(l, z * (.26 + .22 * h))); ${OUT} }`)), wall = new THREE.Mesh(new THREE.PlaneGeometry(64, 2.7).rotateY(Math.PI / 2).translate(0.05, 1.35, 0), M(`void main(){ float s = smoothstep(.0, .03, abs(fract(vU.y * 5. - uTime * .3) - .5)); gl_FragColor = vec4(vec3(.25, 1.3, 1.6), uA * (1. - vU.y) * (1. - vU.y) * (.30 + .06 * s)); ${OUT} }`));
      floor.renderOrder = 3; wall.renderOrder = 4; for (const m of [floor, wall]) { m.frustumCulled = false; g.add(m); } this.scene.add(g);
    }
    this.law.visible = a > 0.01; this.lawU.uA.value = a; this.lawU.uW.value = Math.min(6, w); this.law.position.x = x; this.law.scale.x = dir;
  }
  /** vanishing spray: a white line at the feet of the wall and a hook in front of the ball */
  private foamU = { uA: { value: 0 } }; private foam: THREE.Mesh[] = [];
  setFoam(a: number, wall?: { x: number; z: number; a: number; n: number }, bx = 0, bz = 0) {
    if (!this.foam.length) { const V = 'varying vec2 vU; varying vec3 vP; void main(){ vU = uv * 2. - 1.; vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }', N = 'float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); } ';
      for (const f of ['float r = abs(vU.y) * .22 + (n(vP.xz * 26.) - .5) * .05; float k = smoothstep(.062, .03, r) * smoothstep(1., .96, abs(vU.x));', 'float r = length(vU) * .30, an = atan(vU.x, vU.y); float k = smoothstep(.045, .02, abs(r - .235 + (n(vP.xz * 30.) - .5) * .03)) * smoothstep(1.25, 1.05, abs(an));']) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: this.foamU, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, vertexShader: V, fragmentShader: `varying vec2 vU; varying vec3 vP; uniform float uA; ${N} void main(){ ${f} gl_FragColor = vec4(vec3(.92, .95, .97) * (.75 + .25 * n(vP.xz * 60.)), k * uA); ${OUT} }` })); m.renderOrder = 2; m.position.y = 0.022; this.scene.add(m); this.foam.push(m); } }
    const [w, b] = this.foam; w.visible = b.visible = a > 0.01; this.foamU.uA.value = a; if (!wall) return; const s = Math.sin(wall.a), c = Math.cos(wall.a); w.position.x = wall.x + s * 0.28; w.position.z = wall.z + c * 0.28; w.rotation.y = wall.a; w.scale.set(wall.n * 0.3 + 0.7, 1, 0.22); b.position.x = bx; b.position.z = bz; b.rotation.y = wall.a; b.scale.set(0.3, 1, 0.3);
  }
  setConfetti(on: boolean, at?: THREE.Vector3, a?: string, b?: string, d?: string) { this.confetti.visible = on; if (on) { this.cu.uT0.value = this.t; if (at) this.cu.uCam.value.set(at.x, 0, at.z); if (a) this.cu.uA.value.set(a); if (b) this.cu.uB.value.set(b); if (d) this.cu.uD.value.set(d); } }
  setRain(a: number) { this.ru.uAmt.value = this.su.uWater.value = a; this.rain.visible = this.drops.visible = a > 0; }
  setSnow(a: number) { this.su.uAmt.value = a; this.snow.visible = a > 0; this.snowy = a > 0; }
  private snowy = false; private snow!: THREE.Points; private drops!: THREE.Points; private su = { uTime: this.ru.uTime, uCam: this.ru.uCam, uAir: airU.uAir, uAmt: { value: 0 }, uPx: { value: 900 }, uWater: { value: 0 }, /** the turf in the middle of the picture */ uAt: { value: new THREE.Vector3() } };
  /** the turf wants to know where studs tore it */ tear: ((x: number, z: number, vx: number, vz: number, n: number) => void) | null = null;
  /** a rocket's worth of falling stars above the stands */
  firework(x: number, y: number, z: number, c: string) { for (let i = 0; i < 46; i++) { const a = Math.random() * 6.28, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u), v = 9 + Math.random() * 3; this.spark.emit(x, y, z, Math.cos(a) * s * v, u * v + 2, Math.sin(a) * s * v, C(i % 5 ? c : '#ffffff', 5), 1, 0.55, 0.12, 1.3 + Math.random() * 0.7, 3.2, 1.1); } }
  /** flames licking around the boots of a team whose meter is full */
  aura(x: number, z: number, vx: number, vz: number, k: number) {
    if (Math.random() > k) return; const a = Math.random() * 6.28, r = 0.18 + Math.random() * 0.32;
    this.spark.emit(x + Math.cos(a) * r, 0.05 + Math.random() * 0.25, z + Math.sin(a) * r, vx * 0.55 + R() * 0.5, 1.1 + Math.random() * 1.9, vz * 0.55 + R() * 0.5, C(Math.random() < 0.6 ? '#ff4a0c' : '#ffb030', 2.6), 0.85, 0.13 + Math.random() * 0.09, 0.015, 0.32 + Math.random() * 0.3, -1.2, 1.2);
  }
  /** studs kicking up a little turf at full sprint: water in the rain, powder in the snow, now and then dust on a dry evening */
  step(x: number, z: number, vx: number, vz: number, wet: boolean) {
    this.clod.emit(x + R() * 0.2, 0.05, z + R() * 0.2, vx * 0.12 + R(), 0.9 + Math.random() * 1.3, vz * 0.12 + R(), C(this.snowy ? '#eef4ff' : Math.random() < 0.7 ? '#3f8a30' : '#46331f', 0.8), 1, this.snowy ? 0.03 : 0.022, 0.016, 0.5, 9.8);
    if (wet) this.spray(x, z, vx * 0.2, vz * 0.2, 4); else if (this.snowy) this.puff(x, z, vx * 0.12, vz * 0.12, '#dfe8f6', 0.17, 0.42); else if (Math.random() < 0.3) this.puff(x, z, vx * 0.06, vz * 0.06, '#a69d80', 0.06, 0.36);
  }
  /** a breath of something light low over the ground */
  private puff(x: number, z: number, vx: number, vz: number, c: string, a: number, size: number) { this.smoke.emit(x + R() * 0.3, 0.08, z + R() * 0.3, vx + R() * 0.6, 0.3 + Math.random() * 0.45, vz + R() * 0.6, C(c, 0.66), a, 0.09, size, 0.45 + Math.random() * 0.35, 0.5, 2.4); }
  /** ring of dust thrown up by a trick */
  swirl(x: number, z: number, c: string) { for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.28; this.spark.emit(x + Math.cos(a) * 0.4, 0.1 + Math.random() * 0.5, z + Math.sin(a) * 0.4, Math.cos(a) * 3.4 - Math.sin(a) * 2, 0.6 + Math.random() * 1.2, Math.sin(a) * 3.4 + Math.cos(a) * 2, C(c, 2.4), 0.9, 0.07, 0.01, 0.34 + Math.random() * 0.16, 1, 3); } }
  /** n = 0 for the first person, 1 for the second */
  setSweet(on: boolean, a = 0, b = 0, n = 0) { this.rings[n].u.uSweet.value.set(on ? a : 2, on ? b : 2); }
  setRing(x: number, z: number, rot: number, charge: number, alpha: number, col: string, n = 0) { const { mesh, u } = this.rings[n]; mesh.position.x = x; mesh.position.z = z; mesh.rotation.y = rot; u.uCharge.value = charge; u.uA.value = alpha; u.uCol.value.set(col); mesh.visible = alpha > 0.01; }
  setTarget(x: number, z: number, alpha: number, col = '#ffffff') { this.target.position.x = x; this.target.position.z = z; this.targetU.uA.value = alpha; this.targetU.uCol.value.set(col); this.target.visible = alpha > 0.01; }
  /** arrow over the head of the man who is meant, for the low cameras of corners and free kicks */
  private arrow: THREE.Mesh | null = null;
  setArrow(on: boolean, x = 0, z = 0, size = 1) {
    if (!this.arrow) { this.arrow = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.42, 4, 1).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: C('#ffd21f', 1.5) })); this.arrow.visible = false; this.scene.add(this.arrow); }
    this.arrow.visible = on; if (!on) return; this.arrow.scale.setScalar(size); this.arrow.position.set(x, 2.3 + size * 0.2 + Math.abs(Math.sin(this.t * 5)) * 0.16, z); this.arrow.rotation.y = this.t * 2.4;
  }

  /** turf ripped out by studs */
  divot(x: number, z: number, vx: number, vz: number, n: number) {
    const s = this.snowy, w = this.ru.uAmt.value > 0; this.tear?.(x, z, vx, vz, n);
    for (let i = 0; i < n; i++) { const g = Math.random(); this.clod.emit(x + R() * 0.3, 0.05, z + R() * 0.3, vx * (0.2 + Math.random() * 0.5) + R() * 2.4, 1 + Math.random() * 3.2, vz * (0.2 + Math.random() * 0.5) + R() * 2.4, C(s && g < 0.7 ? '#e6eefa' : g < 0.62 || s ? '#38792a' : w ? '#2e2013' : '#463220', 0.55 + Math.random() * 0.5), 1, 0.02 + Math.random() * 0.03, 0.02, 0.6 + Math.random() * 0.5, 9.8); }
    for (let i = 0; i < n / 5; i++) this.puff(x, z, vx * 0.15, vz * 0.15, s ? '#dfe8f6' : w ? '#9fb2bd' : '#aca588', s ? 0.22 : w ? 0.07 : 0.12, 0.66);
  }
  /** water thrown up: drops that catch the light, and a little mist if it was more than a step */
  spray(x: number, z: number, vx: number, vz: number, n: number) {
    for (let i = 0; i < n; i++) this.spark.emit(x + R() * 0.4, 0.05, z + R() * 0.4, vx * Math.random() * 0.7 + R() * 2.2, 0.8 + Math.random() * 2.5, vz * Math.random() * 0.7 + R() * 2.2, C('#b6cfdf'), 0.5, 0.026, 0.014, 0.28 + Math.random() * 0.24, 9.8);
    if (n > 8) for (let i = 0; i < 1 + n / 14; i++) this.puff(x, z, vx * 0.3, vz * 0.3, '#a9bec9', 0.10, 0.72);
  }
  /** the turf wants to know what a boot or a body has pressed down: from, to, half the width, how much grass it takes away and how much it lays flat */ mark: ((x0: number, z0: number, x1: number, z1: number, w: number, tear: number, press: number) => void) | null = null;
  /** what is left of LOOSE.MOST, and when that was counted */ private loose = LOOSE.MOST; private counted = 0;
  /** m from there to the ball as it is drawn */
  private toBall(x: number, z: number) { const b = this.wake.near.uBall.value; return Math.hypot(x - b.x, z - b.z); }
  /** how many of n bits may fly at (x, z): by quality, by the ball beside it and by what has flown in the last second */
  private spend(n: number, x: number, z: number) {
    this.loose = Math.min(LOOSE.MOST, this.loose + Math.max(0, this.t - this.counted) * LOOSE.BACK); this.counted = this.t; const some = Math.min(Math.round(n * this.share * lerp(LOOSE.CALM, 1, smooth(0.5, LOOSE.FAR, this.toBall(x, z)))), Math.floor(this.loose)); this.loose -= some; return some;
  }
  /** one bit of whatever lies there: water that catches the light, a flake, or on a dry evening a blade, a crumb of earth, now and then a blade that shines as it turns over */
  private bit(x: number, z: number, vx: number, up: number, vz: number) {
    const g = Math.random(), wet = this.ru.uAmt.value > 0, more = Math.random(); if (wet && g < 0.72) { this.spark.emit(x, 0.04, z, vx, up, vz, BITS.drop, 0.62, 0.024, 0.012, 0.2 + 0.18 * more, 9.8); return; } if (this.snowy && g < 0.8) { this.clod.emit(x, 0.04, z, vx, up, vz, BITS.flake, 0.95, 0.027, 0.014, 0.3 + 0.24 * more, 6, 1.6); return; }
    this.clod.emit(x, 0.04, z, vx * 0.85, up, vz * 0.85, wet || this.snowy ? BITS.mud : g < 0.45 ? BITS.blade : g < 0.72 ? BITS.earth : BITS.glint, 1, 0.016 + 0.014 * more, 0.013, 0.32 + 0.24 * more, 9.8, 0.4);
  }
  /** low haze beside a hard one, never in front of the ball */
  private haze(x: number, z: number, vx: number, vz: number, size: number) { if (this.toBall(x, z) < LOOSE.MIST) return; const wet = this.ru.uAmt.value > 0; this.puff(x, z, vx, vz, this.snowy ? '#dfe8f6' : wet ? '#a9bec9' : '#aca588', this.snowy ? 0.18 : wet ? 0.08 : 0.07, size); }
  /** The boot that takes the load of a blow slips and bites. What lies under it flies low and in a narrow fan along (dx, dz), a unit vector: the way that boot is pushed. k = 0..1, how hard; `marks` = the studs leave a short scratch */
  slip(x: number, z: number, dx: number, dz: number, k: number, marks = true) {
    for (let n = this.spend(2 + 15 * k, x, z); n > 0; n--) { const on = (0.8 + 3.3 * k) * (0.4 + 0.6 * Math.random()), side = R() * (0.5 + 1.1 * k), a = 0.12 * Math.random(), b = R() * 0.12; this.bit(x + dx * a - dz * b, z + dz * a + dx * b, dx * on - dz * side, 0.45 + (0.6 + 1.3 * k) * Math.random(), dz * on + dx * side); }
    if (k > 0.55) this.haze(x + dx * 0.15, z + dz * 0.15, dx * k, dz * k, 0.3 + 0.24 * k); if (marks) { const l = 0.08 + 0.26 * k; this.mark?.(x - dx * 0.05, z - dz * 0.05, x + dx * l, z + dz * l, 0.04, 0.05 + 0.2 * k, 0.9); }
  }
  /** A body hits the turf at (x, z) and goes on at (vx, vz) m/s: what lies there is pressed out low on all sides, most of it ahead of him, and the grass under him lies flat. k = 0..1, how hard */
  lands(x: number, z: number, vx: number, vz: number, k: number) {
    for (let n = this.spend(7 + 17 * k, x, z); n > 0; n--) { const a = Math.random() * 6.283, c = Math.cos(a), s = Math.sin(a), out = (0.6 + 1.5 * k) * (0.5 + 0.5 * Math.random()), on = 0.2 + 0.35 * Math.random(); this.bit(x + c * 0.3, z + s * 0.3, c * out + vx * on, 0.4 + (0.6 + 1.2 * k) * Math.random(), s * out + vz * on); }
    if (k > 0.3) for (const u of k > 0.7 ? [-0.25, 0.25] : [0]) this.haze(x + u, z, vx * 0.2 + u, vz * 0.2, 0.4 + 0.3 * k); const v = Math.hypot(vx, vz), l = v > 0.3 ? (0.2 + 0.05 * v) / v : 0; this.mark?.(x - vx * l, z - vz * l, x + vx * l * 1.6, z + vz * l * 1.6, 0.18, 0.02 + 0.05 * k, 0.8);
  }
  /** metres since the ball last threw up water from the grass; seconds in which a keeper who has just caught it may still slide on with it */
  private skim = 0; private slides = 0;
  /** A ball that runs over wet grass throws the water up behind it, the faster the more: the eye finds the ball at the tip of that fan, however small it is. So does one that a keeper slides along with in his gloves */
  private skid(at: THREE.Vector3, size: number, v: THREE.Vector3 | null, dt: number) {
    const { flown, went } = this.wake; this.slides = v ? 0 : Math.max(0, this.slides - dt); const k = v ? smooth(6, 22, Math.hypot(v.x, v.z)) : this.slides ? 0.7 : 0; if (k < 0.05 || at.y - size > (v ? 0.05 : 0.3)) { this.skim = 0; return; } if (flown < 1e-3) return;
    const gap = 0.24 / (k * this.share), dx = went.x / flown, dz = went.z / flown, big = size / F.BALL /* it is drawn larger from far away, and so are its drops */; this.skim = Math.min(this.skim + flown, gap * 4);
    for (; this.skim > gap; this.skim -= gap) {
      const b = size * 0.6 + Math.random() * Math.min(gap, flown), on = 1 + 4 * k * Math.random(), side = R() * (0.8 + 1.8 * k);
      this.spark.emit(at.x - dx * b + R() * size, 0.04, at.z - dz * b + R() * size, dx * on - dz * side, 0.5 + 1.7 * k * Math.random(), dz * on + dx * side, BITS.drop, 0.6, 0.022 * big, 0.012 * big, 0.18 + 0.16 * Math.random(), 9.8);
    }
  }
  /** how fast the ball came to whatever has just met it, m/s */
  get pace() { return this.wake.pace; }
  /** The ball meets a boot, a body, a glove or the woodwork at `pace` m/s: a ring off it, and what the weather has left on it. The turf that goes with a kick is torn by divot() */
  impact(p: THREE.Vector3, pace: number, on: 'boot' | 'body' | 'glove' | 'wood', storm = false) {
    const k = smooth(8, 34, pace), wet = this.ru.uAmt.value > 0, snowy = this.snowy; if (k < 0.02) return;
    this.knock.hit(p, k, storm ? RINGS.storm : snowy ? RINGS.snow : wet ? RINGS.wet : RINGS.dry, this.t);
    const { was } = this.wake, v = 1.6 + 3.2 * k, /** keep = share of the old way of the ball that it flies on with */ fly = (S: Sprites, n: number, c: THREE.Color, a: number, size: number, life: number, grav: number, drag: number, keep = 0) => { for (n = Math.round(n * this.share); n > 0; n--) { const x = R(), y = R(), z = R(), l = Math.hypot(x, y, z) || 1, o = this.wake.near.uSize.value * 1.1; S.emit(p.x + (x / l) * o, p.y + (y / l) * o, p.z + (z / l) * o, (x / l) * v + was.x * keep, (y / l) * v + 0.8 + was.y * keep, (z / l) * v + was.z * keep, c, a, size, size * 0.4, life * (0.7 + 0.6 * Math.random()), grav, drag); } };
    if (on === 'glove') this.slides = 1.2; if (wet && p.y < 0.7 && (on === 'glove' || on === 'body')) this.spray(p.x, p.z, was.x * 0.3, was.z * 0.3, Math.round((8 + 12 * k) * this.share)); // whoever throws himself in front of a low ball lies in the water
    if (wet) fly(this.spark, 6 + 14 * k, BITS.drop, 0.55, 0.028, 0.3, 9.8, 0.6, 0.2); else if (snowy) fly(this.clod, 6 + 12 * k, BITS.flake, 0.95, 0.03, 0.36, 5, 2.4);
    if (on === 'wood') fly(this.clod, 3 + 6 * k, BITS.pale, 0.9, 0.018, 0.3, 9.8, 0.8); else if (on !== 'boot' && !wet) this.smoke.emit(p.x, p.y, p.z, 0, 0.25, 0, BITS.pale, 0.06 + 0.08 * k, 0.16, 0.36 + 0.2 * k, 0.3, 0, 1);
    if (storm) fly(this.spark, 4 + 5 * k, BITS.ember, 0.85, 0.036, 0.2, 2, 3);
  }
  /** Every frame, with the ball as it is drawn and how it flies; null = it does not, somebody has it. told = a replay, where v is only the way from the last picture to this one */
  feedTrail(at: THREE.Vector3, size: number, v: THREE.Vector3 | null, kind: Flight, dt: number, cam: THREE.Camera, told = false) {
    const W = this.wake; W.step(at, size, v, kind, this.snowy, dt, cam.position, told); if (this.ru.uAmt.value > 0) this.skid(at, size, v, dt); if (!v || W.on < 0.35) { this.shed = 0; return; }
    // what comes off it on the way, by the metre: a glint in a storm, water in the rain, powder in the snow, blades of grass if it skims the ground
    const low = at.y < 0.35, wet = this.ru.uAmt.value > 0, storm = W.kind === 'storm', gap = (wet || this.snowy ? 0.5 : storm ? 0.65 : 1.1) / this.share, k = 1 / Math.max(1, v.length()); this.shed = Math.min(this.shed + W.flown, gap * 3);
    for (; this.shed > gap; this.shed -= gap) {
      const b = (size * 1.5 + Math.random() * gap) * k, x = at.x - v.x * b + R() * 0.12, y = Math.max(0.04, at.y - v.y * b + R() * 0.12), z = at.z - v.z * b + R() * 0.12, sx = v.x * 0.08 + R() * 1.4, sz = v.z * 0.08 + R() * 1.4;
      if (storm) this.spark.emit(x, y, z, sx, 0.3 + R() * 1.2, sz, BITS.ember, 0.75, 0.034, 0.008, 0.15 + Math.random() * 0.12, 1.5, 3);
      if (wet) this.spark.emit(x, y, z, sx, low ? 0.8 + Math.random() * 1.4 : R(), sz, BITS.drop, 0.5, 0.024, 0.012, 0.2 + Math.random() * 0.14, 9.8); else if (this.snowy) this.clod.emit(x, y, z, sx, low ? 0.6 + Math.random() : R(), sz, BITS.flake, 0.9, 0.022, 0.012, 0.26 + Math.random() * 0.14, 4, 2); else if (low) this.clod.emit(x, 0.04, z, sx, 0.6 + Math.random() * 0.8, sz, BITS.blade, 1, 0.02, 0.014, 0.34, 9.8);
    }
  }
  /** the picture jumps to another place or time */
  resetTrail() { this.wake.reset(); this.shed = 0; }
  /** and nothing that hangs in the air belongs there: smoke, sparks, bits of turf */
  clearAir() { for (const s of [this.smoke, this.spark, this.clod]) s.clear(); }
  update(dt: number, t: number, cam: THREE.Camera) {
    this.t = t; for (const s of [this.smoke, this.spark, this.clod]) { s.u.uTime.value = t; } this.knock.step(t);
    this.cu.uTime.value = this.ru.uTime.value = this.targetU.uTime.value = t; this.ru.uCam.value.copy(cam.position);
    if (this.rain.visible) { const m = cam.getWorldDirection(this.ru.uMid.value).multiplyScalar(AHEAD).add(cam.position); m.y = Math.max(10, cam.position.y - 6); }
    if (this.drops.visible) { const d = cam.getWorldDirection(this.su.uAt.value), k = d.y < -0.05 ? Math.min(40, cam.position.y / -d.y) : 14; d.multiplyScalar(k).add(cam.position).setY(0); }
    this.flareAcc += dt;
    if (this.flareAcc > 0.1) { this.flareAcc = 0; for (const f of this.flares) { if (!this.lit || f.on <= 0) continue; f.on -= 0.1; const c = f.c, pale = c.clone().lerp(new THREE.Color(0.8, 0.74, 0.74), 0.22 + Math.random() * 0.3).multiplyScalar(0.62); this.smoke.emit(f.x + R() * 0.5, f.y + 1.9, f.z + R() * 0.5, 1.5 + R() * 1.6, 1.7 + Math.random() * 1.5, R() * 1.5, pale, 0.17, 0.4, 4.6 + Math.random() * 3.8, 3.6 + Math.random() * 2.4, -0.05, 0.34); if (Math.random() < 0.6) this.spark.emit(f.x, f.y + 1.8, f.z, 0, 0.2, 0, c.clone().lerp(new THREE.Color(1, 0.7, 0.5), 0.3), 0.32, 3.2, 2.4, 0.4); this.spark.emit(f.x, f.y + 1.75, f.z, R(), R() * 0.5, R(), c.clone().lerp(new THREE.Color(1, 0.8, 0.6), 0.4).multiplyScalar(9), 0.9, 0.55, 0.3, 0.13); } }
    for (const s of [this.smoke, this.spark, this.clod]) s.flush();
  }
}
