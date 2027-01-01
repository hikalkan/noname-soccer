import * as THREE from 'three';

/**
 * What a man wears, seen from close: knit, woven cloth, seams, folds, the upper of a boot, the foam of a glove. Colours and patterns are none of its
 * business (kit.ts and view.ts), it only says how a surface is made and how light runs over it. All of it hangs on the resting body in metres.
 * Two small pictures, made here once for everybody, carry the detail: their smaller copies are smooth, so whatever is finer than a pixel turns into
 * its own average instead of flickering, and one read in the shader costs less than the sums behind it.
 */
const N = 256;
/** cells of the knit in one picture, metres one picture of folds covers, steepest slope each of the two can hold */
const CELLS = 8, FOLD = 0.512, STEEP_KNIT = 1, STEEP_FOLD = 0.6;

type Field = (u: number, v: number) => number;
const wrap = (i: number, n: number) => ((i % n) + n) % n;
/** smooth noise -1..1 with w by h cells that repeats after the last one: always the same for the same seed */
function noise(w: number, h: number, seed: number): Field {
  const gx = new Float32Array(w * h), gy = new Float32Array(w * h), ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  for (let i = 0; i < gx.length; i++) { const q = Math.sin(i * 12.9898 + seed * 78.233 + 1) * 43758.5453 * Math.PI * 2; gx[i] = Math.cos(q); gy[i] = Math.sin(q); }
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, l = wrap(i, w), r = wrap(i + 1, w), a = wrap(j, h) * w, b = wrap(j + 1, h) * w, u = ease(f);
    const p = gx[a + l] * f + gy[a + l] * g, q = gx[a + r] * (f - 1) + gy[a + r] * g, s = gx[b + l] * f + gy[b + l] * (g - 1), t = gx[b + r] * (f - 1) + gy[b + r] * (g - 1), top = p + (q - p) * u; return (top + (s + (t - s) * u - top) * ease(g)) * 1.5;
  };
}

/** a picture of a surface that repeats: slope along both sides (red, green), height around its mean (blue), and something else (alpha). `height` and `size` in metres, u and v 0..1 */
function relief(height: Field, size: number, steep: number, other: Field): THREE.DataTexture {
  const H = new Float32Array(N * N), d = new Uint8ClampedArray(N * N * 4), k = (255 * N) / (4 * size * steep); let mean = 0, span = 0;
  for (let i = 0; i < H.length; i++) mean += (H[i] = height((i % N) / N, Math.floor(i / N) / N)) / H.length; for (const h of H) span = Math.max(span, Math.abs(h - mean));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = y * N + x, up = wrap(y + 1, N) * N + x, down = wrap(y - 1, N) * N + x, on = y * N + wrap(x + 1, N), off = y * N + wrap(x - 1, N);
    d[o * 4] = 127.5 + (H[on] - H[off]) * k; d[o * 4 + 1] = 127.5 + (H[up] - H[down]) * k; d[o * 4 + 2] = 127.5 * (1 + (H[o] - mean) / span); d[o * 4 + 3] = 255 * other(x / N, y / N);
  }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

/** sports knit: rows of loops with small holes between them, wider ones inside of a lozenge as big as the picture. Alpha: grain without a direction, for leather and foam */
const knit = () => {
  const fine = noise(48, 48, 3), coarse = noise(20, 20, 5);
  return relief((u, v) => {
    const x = u * CELLS, y = v * CELLS, row = Math.floor(y), a = x + (row & 1) * 0.5, dx = a - Math.floor(a) - 0.5, dy = y - row - 0.5, open = Math.min(1, Math.max(0, (0.62 - Math.abs(u - 0.5) - Math.abs(v - 0.5)) * 5));
    return 0.00006 * Math.cos(x * Math.PI * 4) - (0.0002 + 0.00026 * open) * Math.exp(-(dx * dx * 16 + dy * dy * 18));
  }, 1 / 31.25, STEEP_KNIT, (u, v) => 0.5 + 0.34 * fine(u * 48, v * 48) + 0.26 * coarse(u * 20, v * 20));
};

/** how thin cloth hangs: long round folds with a narrow valley between them, most of them down, some aslant. Alpha: soft spots */
const folds = () => {
  const roll = (n: number) => Math.sqrt(n * n + 0.004), curl = noise(4, 3, 11), down = noise(9, 2, 1), aslant = noise(6, 3, 2), some = noise(3, 3, 7), spots = noise(7, 7, 21), specks = noise(19, 19, 23);
  return relief((u, v) => {
    const bend = curl(u * 4, v * 3) * 0.55; return 0.0085 * roll(down(u * 9 + bend, v * 2 + bend * 0.5)) + 0.0070 * roll(aslant(u * 6 + v * 6 + bend, v * 3)) * (0.5 + 0.5 * some(u * 3, v * 3));
  }, FOLD, STEEP_FOLD, (u, v) => 0.5 + 0.40 * spots(u * 7, v * 7) + 0.25 * specks(u * 19, v * 19));
};

let made: { uKnit: { value: THREE.DataTexture }; uFold: { value: THREE.DataTexture } } | null = null;
/** the same two pictures for every player of every match */
export const clothUniforms = () => (made ??= { uKnit: { value: knit() }, uFold: { value: folds() } });

const VERT = /* glsl */ `
varying vec2 vFold;                                                    // how loose the cloth hangs here, how much a joint squeezes it`;
/** in the body of the vertex shader, where `loose` is known. Two bones that turn against each other shorten the axes of their mixture: the shorter, the more cloth has nowhere to go */
const VERT_FOLD = /* glsl */ `
  vFold = vec2(loose, 0.);
  #ifdef USE_SKINNING
    vFold.y = clamp(1.5 * (3. - dot(skinMatrix[0].xyz, skinMatrix[0].xyz) - dot(skinMatrix[1].xyz, skinMatrix[1].xyz) - dot(skinMatrix[2].xyz, skinMatrix[2].xyz)), 0., 1.);
  #endif`;

const FRAG = /* glsl */ `
uniform sampler2D uKnit, uFold; uniform vec3 uSway; uniform float uFlap;
varying vec2 vFold;
vec4 gSeam;                                                            // the nearest seam: the direction across it, and how far away it is
void seam(float d, vec3 across) { if (abs(d) < abs(gSeam.w)) gSeam = vec4(across, d); }
/** metres from the lower edge of the ribbed collar, over the cloth and not through the air: below 0 is the collar. Its opening leans forward, from the nape to the throat */
float collar(vec3 p) { return length(vec2(p.x, (p.z + .02) * 1.03)) - .0948 + max(1.5116 - .282 * p.z - p.y, 0.); }
/** how far a point of a glove faces out of the back of the hand, -1 is the palm. The fingers are curled, their backs turn with them. u: metres along the arm, the wrist is at .54 */
float handBack(vec3 p, float u) { float bend = .9 * smoothstep(.625, .700, u), s = p.x < 0. ? -1. : 1.; return dot(vRestN, vec3(s * (cos(bend) + sin(bend)), cos(bend) - sin(bend), 0.) * .7071); }
/** what a glove is made of: x the strap around the wrist, y its end that closes on the back, z the back of the hand and no palm, w stretch cloth: around the cuff, between the fingers and along the edge of the hand. Sculpted by build_arm() in art/body.py */
vec4 glove(vec3 p, float u) {
  float o = handBack(p, u), soft = .0005 + gPx * .35, on = abs(u - .522), strap = smoothstep(.0128 + soft, .0128 - soft, on);
  float end = strap * smoothstep(.0095 + soft, .0095 - soft, on) * smoothstep(.0205 + soft, .0205 - soft, abs(p.z + .011)) * smoothstep(.15, .30, o);
  float side = (1. - smoothstep(.34, .50, abs(o))) * smoothstep(.548, .556, u), cuff = smoothstep(.541 + soft, .541 - soft, u);
  return vec4(strap, end, smoothstep(.15, .45, o), max(side, cuff) * (1. - strap));
}
/** the lacing of a boot: x a lace, y its light: less where another one crosses over it, z the ring of an eyelet, w the panel all of it lies on. Sculpted by boot_laces() in art/body.py */
vec4 laces(vec3 p) {
  float m = abs(p.x) - .1155, s = (.1045 - p.y) * .4930 + (p.z - .024) * .8700, row = s / .0138, i = floor(row), way = (1. - 2. * (row - i)) * .0150, soft = .0004 + gPx * .4;
  float a = smoothstep(.0022 + soft, .0022 - soft, abs(m - way) * .418), b = smoothstep(.0022 + soft, .0022 - soft, abs(m + way) * .418), odd = step(.25, fract(i * .5)), top = mix(b, a, odd), low = mix(a, b, odd);
  float ring = length(vec2(abs(m) - .0172, s - clamp(floor(row + .5), 0., 5.) * .0138)), panel = step(-.0080, s) * step(s, .0790) * step(.050, p.y), eye = smoothstep(.0042 + soft, .0042 - soft, ring) * panel;
  return vec4(max(top, low) * smoothstep(.0185, .0165, abs(m)) * step(-.0045, s) * step(s, .0745) * panel * (1. - eye), 1. - .55 * exp(-m * m * 28000.) * low * (1. - top), eye, panel);
}
/** pictures of knit per metre, how each of its sides runs over q: a row for every region, 6 is the glove. A table that is read and no choice between constants, like the teeth in visage.ts: the D3D11 compiler would carry each of them on into the lengths and logarithms behind it */
const vec4 THREAD[8] = vec4[8](vec4(31.25, 0., 0., 31.25), vec4(31.25, 0., 0., 31.25), vec4(62.5, 62.5, -15.625, 15.625), vec4(50., 0., 0., 25.), vec4(62.5, 0., 0., 62.5), vec4(31.25, 0., 0., 31.25), vec4(93.75, 0., 0., 93.75), vec4(93.75, 0., 0., 93.75));
/** gives a coloured surface its material. print: how much of this point is a printed number */
void tailor(vec3 p, float print, inout vec3 col) {
  float s = p.x < 0. ? -1. : 1., ax = abs(p.x), u = (ax - .187 - p.y + 1.438) * .7071, turn = .16297, rib = 0., hang = 0., squeeze = 0., deep = 0., tint = 0., rain = smoothstep(.5, .85, uWet); gSeam = vec4(0., 0., 0., 9.);
  // the cloth lies around an axis (trunk, arm, leg): c is where we are in the section, X the direction of c.x, B the way along; q are metres of cloth around and along
  vec2 c = vec2(p.x, p.z + .005), q; vec3 X = vec3(1., 0., 0.), B = vec3(0., 1., 0.), T; float along = p.y; vec4 thread = THREAD[int(gReg * (1. - step(5.5, gReg) * (1. - step(.505, u))))];          // the sleeve of a keeper, down to his glove, is knitted like the shirt
  bool arm = gReg > 5.5 || (gReg < 1.5 && p.y > 1.235 && (ax - .15) * .994 + (p.y - 1.5) * .111 > 0.);
  if (arm) { X = vec3(s * .7071, .7071, 0.); B = vec3(s * .7071, -.7071, 0.); c = vec2((ax - .187 + p.y - 1.438) * .7071, p.z + .015); along = u; turn = .0509; }
  else if (gReg > 2.5) { c = vec2(p.x - s * .11, p.z + .004); turn = .0509; }
  float round1 = atan(c.x, c.y); T = (X * c.y - vec3(0., 0., c.x)) / max(length(c), .001); q = vec2(round1 * turn, along);
  if (gReg > .5 && (gReg < 1.5 || (arm && u < .505))) {                 // ---- shirt: a knit that breathes
    hang = .40 + .80 * vFold.x; squeeze = 1.; deep = 1.; tint = .30; gRough = .80; gSpec = .42; gCloth = 1.;
    if (gReg < 1.5) {
      float yoke = p.y - 1.447 - .15 * max(p.z, 0.) + .25 * max(ax - .05, 0.);
      if (arm) seam(u - .1735, B); else { if (p.y > 1.38) seam(yoke, vec3(s * .24, .97, 0.)); if (yoke > 0.) { q = p.xz; T = vec3(1., 0., 0.); B = vec3(0., 0., 1.); } }      // shoulders: a piece of its own, front to back
      if (p.y > 1.235) seam((ax - .15) * .994 + (p.y - 1.5) * .111, vec3(s * .994, .111, 0.));
      else if (ax > .10) { float gore = abs(p.z + .002) - .031; seam(gore, vec3(0., 0., p.z < -.002 ? -1. : 1.)); float airy = smoothstep(.001, -.001, gore); deep += .8 * airy; tint += .22 * airy; col *= 1. - .05 * airy; }      // under the arm an airier strip down to the hem
      seam(p.y - .898 - .010 * smoothstep(.06, .19, ax), vec3(0., 1., 0.));          // the hem rises at the sides, hem_rise() in art/body.py
      if (p.y > 1.42) { float band = collar(p), in1 = smoothstep(.001, -.001, band); seam(band, vec3(p.x, -.09, p.z + .02) * 8.); rib = in1 * .8; hang *= 1. - in1; deep *= 1. - in1; }
    }
  } else if (gReg > 1.5 && gReg < 2.5) {                               // ---- shorts: woven, smoother and stiffer, fine ribs aslant
    hang = .35 + .55 * vFold.x; squeeze = .8; deep = .55; tint = .16; gRough = .64; gSpec = .56; gCloth = .7;
    if (p.y > .78) seam(p.x, X); if (ax > .12) seam(abs(p.z + .002) - .0270, vec3(0., 0., p.z < -.002 ? -1. : 1.)); if (p.z < -.02) seam((p.y - .775 - .45 * (ax - .03)) * .912, vec3(-s * .41, .912, 0.));
    seam(p.y - .6395, B); gAO *= 1. - .42 * smoothstep(.800, .872, p.y);                                    // and the shirt that hangs over them keeps the light off
  } else if (gReg > 2.5 && gReg < 3.5) {                               // ---- socks: thick ribs, dull and woolly
    hang = .10; squeeze = .35; deep = .9; tint = .26; rib = 1.; gRough = .95; gSpec = .20; gCloth = 1.35; seam(p.y - .4135, B);
  } else if (gReg > 3.5 && gReg < 4.5) {                               // ---- boots: a thin glossy skin over a knit, a hard plate below
    float mid = abs(p.x - s * .1155), plate = smoothstep(.0225, .0205, p.y), sock = smoothstep(.078, .090, p.y); q = vec2(p.z, p.y - mid); T = vec3(0., 0., 1.);
    deep = .8 * (1. - plate) * (1. + sock); tint = .26 * (1. - plate); gRough = mix(mix(.42, .82, sock), .26, plate); gSpec = mix(mix(.95, .35, sock), 1., plate); gCloth = .6 * sock;
    float ridge = (p.z + mid * .55) * 820., some = smoothstep(.062, .082, p.z) * (1. - plate) * smoothstep(.0050, .0022, gPx); gBump += T * cos(ridge) * .06 * some; col *= 1. + .03 * sin(ridge) * some;          // ridges on the toes, to grip the ball
    seam(p.y - .0225, vec3(0., 1., 0.)); if (p.y > .0265) { seam(p.z - .112 + mid * .7, T); seam(p.z + .018 - (p.y - .05) * .55, T); }
    vec4 tie = laces(p); if (tie.w > .5) seam(mid - .0248, vec3(p.x < s * .1155 ? -1. : 1., 0., 0.)); float cord = tie.x * smoothstep(.0060, .0025, gPx);
    gRough = mix(mix(gRough, .88, cord), .30, tie.z); gSpec = mix(gSpec, .25, cord); gCloth += .5 * cord; float twine = (p.z * .87 - p.y * .49 + mid * .6) * 3600., thin = cord * smoothstep(.0010, .0004, gPx); gBump += T * cos(twine) * .16 * thin; col *= 1. + .09 * sin(twine) * thin;          // woven cord
  } else if (arm) {                                                    // ---- gloves: dull foam inside, a smooth back with a ribbed shield and blocks over the knuckles, stretch cloth between them, a strap around the wrist
    vec4 made = glove(p, u); float outer = handBack(p, u), strap = made.x, back = made.z * (1. - strap), aa = u - .54 - .10 * (p.z + .015); q = vec2(p.z, u); T = vec3(0., 0., 1.);
    deep = mix(mix(.42, .16, back), .90, made.w); tint = mix(mix(.20, .06, back), .20, made.w); gRough = mix(mix(mix(.94, .52, back), .70, strap), .90, made.w); gSpec = mix(mix(mix(.22, .62, back), .45, strap), .20, made.w); gCloth = mix(.5 * (1. - back), .9, made.w);
    float roll = aa * 628., some = back * (1. - made.w) * smoothstep(.0215, .0245, aa) * smoothstep(.0650, .0620, aa) * smoothstep(.030, .027, abs(p.z + .014)) * smoothstep(.0085, .0035, gPx); gBump += B * cos(roll) * .11 * some; col *= 1. + .03 * sin(roll) * some;
    if (u > .548) seam((abs(outer) - .42) * .0118, outer < 0. ? -X : X);                                      // where back and palm meet the sides of the fingers
    if (outer > .3) { seam(aa - .0675, B); seam(aa - .0985, B); }                                             // the grooves of glove_foam() in art/body.py: shield, blocks, fingers
    else if (outer < -.3 && u > .55) { vec2 root = vec2(u - .572, p.z - .022); float away = max(length(root), .001); seam(away - .028, (B * root.x + vec3(0., 0., root.y)) / away); }          // and around the ball of the thumb
    seam(abs(u - .522) - .0130, u < .522 ? -B : B);
  }
  // ---- reads, for everybody, skin too: a read inside of a branch is what the D3D11 compiler cannot stand. The knit half a step softer than it need be: its rows must be gone before they are as thin as two pixels
  vec2 lag = vec2(dot(uSway, T), uSway.y) * vFold.x * .9;
  vec4 k = textureLod(uKnit, vec2(dot(q, thread.xy), dot(q, thread.zw)), max(log2(gPx * ${N}. * max(length(thread.xy), length(thread.zw))) + .5, 0.));
  float soft = max(log2(gPx * ${(N / FOLD).toFixed(1)}), 0.); vec4 f = textureLod(uFold, (q - lag) * ${(1 / FOLD).toFixed(6)}, soft), g = textureLod(uFold, (q.yx + vec2(.17, .05)) * ${(1 / FOLD).toFixed(6)}, soft);
  if (gReg < .5) return;
  // ---- folds: they hang down where it is loose, breathe with the flutter of the cloth, and lie across where a joint squeezes it
  float gust = 1. + .55 * vFold.x * uFlap * sin(uTime * 15. + dot(p, vec3(17., 9., 13.))); hang *= gust; squeeze *= vFold.y;
  float dent = (f.z * 2. - 1.) * hang + (g.z * 2. - 1.) * squeeze; vec2 slope = ((f.xy * 2. - 1.) * hang + (g.yx * 2. - 1.) * squeeze * 1.2) * ${STEEP_FOLD.toFixed(1)};
  gAO *= 1. - .34 * clamp(-dent, 0., 1.); col *= 1. + .13 * clamp(dent, -1., 1.);
  // ---- threads, thin under a printed number
  k.xyz = (k.xyz * 2. - 1.) * (1. - .8 * print); slope += (k.x * thread.xy + k.y * thread.zw) * deep * .032; col *= 1. + k.z * tint; gRough += (k.a - .5) * .16;
  float ribs = round1 * 92., fine = rib * smoothstep(.0024, .0010, gPx); slope.x += cos(ribs) * .34 * fine; col *= 1. + .10 * sin(ribs) * fine;
  gBump += T * slope.x + B * slope.y;
  // ---- seams: a groove with a row of stitches on either side. Wider and paler when it is thinner than a pixel
  float wide = .0013 + gPx * .45, e = gSeam.w / wide, line = exp(-e * e) * .0013 / wide * (1. - .7 * print), near = smoothstep(.0019, .0008, gPx) * (1. - print);
  float stitch = near * smoothstep(.0010, .0004, abs(abs(gSeam.w) - .0034)) * smoothstep(-.35, .15, sin((q.x + q.y) * 1745.)); gBump += gSeam.xyz * e * line * .9; col *= 1. - .36 * line; col = mix(col, col * 1.35 + .012, stitch * .7); gRough = mix(gRough, .55, stitch * .5);
  gRough = mix(gRough, .46, print * .8); gSpec = mix(gSpec, .75, print * .8);
  float soaked = rain * min(gCloth, 1.) * smoothstep(.15, .75, f.a); col *= 1. - .10 * soaked; gRough -= .20 * soaked; gSpec += .25 * soaked;          // rain lies on it in spots
}
`;
export const CLOTH = { VERT, VERT_FOLD, FRAG };
