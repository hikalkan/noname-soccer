import * as THREE from 'three';
import { Rng } from '../core/math.ts';
import type { Quality } from './post.ts';

/** metres the map covers: the pitch and the first steps beyond its lines */
export const MAP = { W: 110, H: 70.46 };
const MAX = 1600, FEET = 50, clamp01 = (x: number) => Math.min(1, Math.max(0, x)), R = () => Math.random() - 0.5;

/**
 * The memory of the turf: one map of the whole pitch that lives on the GPU and is written by small stamps.
 * red = grass torn out: adds up and stays. alpha = grass or snow pressed down: the deepest mark counts, and it slowly stands up again
 */
export class Marks {
  rt: THREE.WebGLRenderTarget; /** stamps waiting for the next flush */ n = 0;
  readonly a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); readonly b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private scene = new THREE.Scene(); private cam = new THREE.Camera(); private geo = new THREE.InstancedBufferGeometry(); private healer: THREE.Mesh; private uSub = { value: new THREE.Vector4() };
  private foot = new Float32Array(FEET * 5); private ball = new THREE.Vector3(); private thin: number; private wait = 0; private healed = 0; private live = 0; private wipe = false; /** where the grass is thin before anybody has played: another place every match, the same ones after every start */ private season = new Rng(1871);

  constructor(q: Quality) {
    const w = q === 'high' ? 3072 : q === 'medium' ? 2048 : 1536; this.thin = (MAP.W / w) * 1.2;      // anything thinner than this would break up into dots
    this.rt = new THREE.WebGLRenderTarget(w, Math.round((w * MAP.H) / MAP.W), { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: q === 'low' ? 2 : 8 });
    const over = { depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;
    this.healer = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...over, blendEquation: THREE.ReverseSubtractEquation, uniforms: { uSub: this.uSub }, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform vec4 uSub; void main(){ gl_FragColor = uSub; }' }));
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [k, v] of [['a', this.a], ['b', this.b]] as const) { v.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute(k, v); }
    const stamps = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ ...over, blendEquation: THREE.AddEquation, blendEquationAlpha: THREE.MaxEquation, vertexShader: STAMP_V, fragmentShader: STAMP_F }));
    stamps.renderOrder = 1; for (const m of [this.healer, stamps]) { m.frustumCulled = false; this.scene.add(m); }
  }

  /** a mark from one point to the other, `w` = half its width; `tear` takes grass away, `press` lays it down */
  stamp(x0: number, z0: number, x1: number, z1: number, w: number, tear: number, press: number) {
    if (this.n >= MAX) return; const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), i = this.n++;
    this.a.setXYZW(i, (x0 + x1) / 2, (z0 + z1) / 2, l / 2, Math.max(w, this.thin)); this.b.setXYZW(i, l > 1e-4 ? dx / l : 1, l > 1e-4 ? dz / l : 0, tear, press);
  }

  /** a clean pitch before a match, worn only where every pitch is */
  fresh() {
    this.n = 0; this.wipe = true; this.foot.fill(0); this.ball.set(0, 0, 0); const S = this.season;
    const wear = (n: number, x: number, z: number, rx: number, rz: number, k: number) => { for (let i = 0; i < n; i++) { const r = S.next() ** 0.7, t = S.next() * 6.283, X = x + Math.cos(t) * r * rx, Z = z + Math.sin(t) * r * rz, l = 0.05 + S.next() * 0.14, a = S.next() * 3.14; this.stamp(X, Z, X + Math.cos(a) * l, Z + Math.sin(a) * l, 0.05 + S.next() * 0.09, k * (1 - r * 0.7) * (0.5 + S.next()), 0); } };
    for (const s of [-1, 1]) { wear(420, s * 48.6, 0, 1.9, 4.2, 0.17); wear(60, s * 38.7, 0, 0.75, 0.5, 0.08); for (const z of [-3.6, 3.6]) wear(34, s * 44.2, z, 0.6, 0.5, 0.07); } wear(130, 0, 0, 1.5, 1.2, 0.08);      // goal mouth, penalty spot, where goal kicks are taken; kick-off
  }

  /** boots, as the contact shadows know them: three spots per body (hips, left, right), `k` fades while a boot leaves the ground. Per boot: where it is, where its last print is, for how long it has been gliding */
  walk(m: ArrayLike<number>, k: ArrayLike<number>, dt: number) {
    const F = this.foot; let j = 0;
    for (let s = 0; s + 2 < k.length && j < F.length; s += 3) for (let i = s + 1; i < s + 3; i++, j += 5) {
      const o = i * 16, x = m[o + 12], z = m[o + 14], v = Math.hypot(x - F[j], z - F[j + 1]) / dt, slides = k[i] > 0.935 && v > 3 && v < 16; F[j + 4] = slides ? F[j + 4] + dt : 0;
      if (F[j + 4] > 0.08) { this.stamp(F[j], F[j + 1], x, z, 0.05, 0.10, 0.8); F[j + 2] = x; F[j + 3] = z; }      // longer than the last bit of a step: he slides
      else if (k[i] > 0.86 && v < 1.6) { // it stands: one print per step, and the length of the stride tells how fast he runs
        const l = Math.hypot(x - F[j + 2], z - F[j + 3]); if (l > 0.22) { const q = Math.hypot(m[o + 8], m[o + 10]) || 1, fx = m[o + 8] / q, fz = m[o + 10] / q, run = l < 6.5 ? clamp01((l - 2.2) / 2.2) : 0; this.stamp(x - fx * 0.03, z - fz * 0.03, x + fx * 0.15, z + fz * 0.15, 0.055, 0.012 + 0.055 * run * run, 0.62 + 0.38 * run); F[j + 2] = x; F[j + 3] = z; }
      }
      F[j] = x; F[j + 1] = z;
    }
  }

  /** the ball: a groove while it rolls, a dent where it lands */
  roll(p: { x: number; y: number; z: number }, r: number) {
    const B = this.ball, down = p.y - r < 0.03, l = Math.hypot(p.x - B.x, p.z - B.z); if (!down) { B.y = 0; return; } if (B.y && l < 0.07) return;
    if (B.y && l < 2.5) this.stamp(B.x, B.z, p.x, p.z, 0.045, 0, 0.5); else this.stamp(p.x, p.z, p.x, p.z, 0.075, 0.03, 0.9); B.set(p.x, 1, p.z);
  }

  /** a man who slides: the flattened lane of his body and the furrows of studs and knee inside it */
  slide(x0: number, z0: number, x1: number, z1: number, w: number, a: number) {
    const l = Math.hypot(x1 - x0, z1 - z0) || 1, dx = (x1 - x0) / l, dz = (z1 - z0) / l; this.stamp(x0, z0, x1, z1, w * 0.62, 0.10 * a, 0.95);
    for (let i = 0; i < 6; i++) { const s = R() * w, u = Math.random() * 0.35, v = 0.6 + Math.random() * 0.4, e = R() * 0.07; this.stamp(x0 + dx * l * u - dz * s, z0 + dz * l * u + dx * s, x0 + dx * l * v - dz * (s + e), z0 + dz * l * v + dx * (s + e), 0.035 + Math.random() * 0.04, a * (0.35 + Math.random() * 0.45), 1); }
  }

  /** a few studs' worth of turf gone: shots, tackles, sharp turns */
  tear(x: number, z: number, vx: number, vz: number, k: number) { const v = Math.hypot(vx, vz) || 1, l = 0.10 + 0.30 * k; for (let i = 0; i < 2; i++) { const X = x + R() * 0.16, Z = z + R() * 0.16; this.stamp(X, Z, X + (vx / v) * l, Z + (vz / v) * l, 0.045 + 0.03 * k, 0.12 + 0.38 * k, 0.9); } }

  /** writes what has piled up; `stay` = seconds until the deepest mark has stood up again */
  update(r: THREE.WebGLRenderer, dt: number, stay: number) {
    if (this.n) this.live = stay; else this.live -= dt; if (this.live > 0) this.healed += (dt * 255) / stay;
    this.wait -= dt; const h = Math.floor(this.healed); if ((!this.n && !h && !this.wipe) || (this.wait > 0 && !this.wipe)) return;
    this.wait = 0.06; this.healed -= h; this.healer.visible = h > 0 || this.wipe; if (this.wipe) this.uSub.value.setScalar(1); else this.uSub.value.set(0, 0, 0, h / 255); this.wipe = false;
    this.geo.instanceCount = this.n; if (this.n) for (const t of [this.a, this.b]) { t.clearUpdateRanges(); t.addUpdateRange(0, this.n * 4); t.needsUpdate = true; } this.n = 0;
    const old = r.getRenderTarget(), auto = r.autoClear; r.autoClear = false; r.setRenderTarget(this.rt); r.render(this.scene, this.cam); r.setRenderTarget(old); r.autoClear = auto;
  }
}

// a = middle, half length, half width; b = direction, tear, press
const STAMP_V = /* glsl */ `attribute vec4 a, b; varying vec2 vQ, vH, vK; varying float vR;
void main(){ vH = a.zw; vK = b.zw; vR = fract(dot(a.xy, vec2(7.31, 3.17))); vQ = position.xy * vec2(a.z + a.w, a.w); vec2 p = a.xy + vQ.x * b.xy + vQ.y * vec2(-b.y, b.x); gl_Position = vec4(p * 2. / vec2(${MAP.W.toFixed(1)}, ${MAP.H}), 0., 1.); }`;
const STAMP_F = /* glsl */ `varying vec2 vQ, vH, vK; varying float vR;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
void main(){ float k = smoothstep(1., .35, length(vec2(max(abs(vQ.x) - vH.x, 0.), vQ.y)) / vH.y);
  float rip = smoothstep(.10, .70, n(vec2(vQ.x * 2.6, vQ.y * 13.) + vR * 91.));      // turf comes off in strips along the way, never evenly
  gl_FragColor = vec4(vK.x * k * (.35 + .75 * rip), 0., 0., vK.y * k); }`;
