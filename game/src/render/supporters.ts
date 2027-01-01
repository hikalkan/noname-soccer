import * as THREE from 'three';
import { clamp, clamp01, damp, hypot, Rng, smooth } from '../core/math.ts';
import { F } from '../game/field.ts';
import { ROOF, STANDS } from './daylight.ts';
import { IN_WAY, SD } from './stadium.ts';
import type { Ev } from '../game/types.ts';
import type { Sim } from '../game/sim.ts';

/*
 * The people in the stands. One low figure made of rings, one head full of moods, both written in GLSL: close to the lens every man is a
 * body of his own, further away the same body has been painted into an atlas. What he does follows from who he is, how the match goes and
 * which news has reached him. News runs through the stand from where it happened, and the two sides never take it the same way.
 */

/** What people in a stand do. Left hand and lean, right hand and nod (+ = down), how far both hands swing with sway and hop, then knees, scarf in the hands, scatter from man to man, pace. Metres seen from the chest, x to his own left */
export const ACTS = {
  idle: [0.25, -0.57, 0.04, 0.03, -0.25, -0.57, 0.05, 0, 0, 0, 0.015, 0.025, 0, 0, -0.015, 0, 0, 0, 0.03, 0.25],
  fold: [-0.10, -0.21, 0.19, -0.02, 0.11, -0.25, 0.17, 0.03, 0, 0, 0, 0.02, 0, 0, 0, 0, 0, 0, 0.015, 0.2],
  clap: [0.085, -0.10, 0.32, 0.05, -0.085, -0.12, 0.32, 0, 0.06, 0.012, 0, 0.02, -0.06, 0.012, 0, 0, 0, 0, 0.07, 2.6],
  sing: [0.26, -0.38, 0.10, 0.04, -0.20, 0.38, 0.24, -0.12, 0, 0.02, 0.02, 0.04, 0.02, 0.09, 0.09, 0, 0, 0, 0.08, 1.3],
  scarf: [0.40, 0.40, 0.08, -0.02, -0.40, 0.40, 0.08, -0.08, 0.03, 0.05, 0, 0.10, 0.03, -0.05, 0, 0, 0, 1, 0.05, 0.55],
  jump: [0.24, 0.44, 0.04, -0.03, -0.24, 0.44, 0.04, -0.16, 0.05, 0.10, 0.03, 0.03, -0.05, 0.10, 0.03, 0.20, 0.16, 0, 0.13, 1],
  fists: [0.24, 0.10, 0.20, -0.06, -0.24, 0.10, 0.20, -0.18, 0.03, 0.12, 0.04, 0.05, -0.03, 0.12, 0.04, 0.06, 0.07, 0, 0.07, 1.15],
  head: [0.10, 0.30, -0.01, 0.04, -0.10, 0.30, -0.01, 0.10, 0, 0, 0, 0.03, 0, 0, 0, 0, 0, 0, 0.012, 0.3],
  pray: [0.025, 0.10, 0.19, 0.07, -0.025, 0.09, 0.19, 0.12, 0, 0.012, 0, 0.015, 0, 0.012, 0, 0, 0, 0, 0.02, 0.5],
  throw: [0.46, 0.02, 0.24, 0.10, -0.46, 0.02, 0.24, -0.06, 0.03, 0.12, 0.05, 0.04, -0.03, 0.12, 0.05, 0, 0, 0, 0.06, 1.2],
  link: [0.47, -0.03, -0.03, 0.02, -0.47, -0.03, -0.03, 0, 0, 0, 0, 0.13, 0, 0, 0, 0, 0, 0, 0.02, 1],
  pogo: [0.12, 0.10, 0.30, -0.02, -0.12, 0.10, 0.30, -0.10, -0.08, 0.03, 0, 0.02, 0.08, 0.03, 0, 0.12, 0.10, 0, 0.06, 1],
};
export type Act = keyof typeof ACTS;
const NAMES = Object.keys(ACTS) as Act[];
export const ACT = Object.fromEntries(NAMES.map((k, i) => [k, i])) as Record<Act, number>;
export const ACT_DATA = new Float32Array(NAMES.flatMap((k) => ACTS[k]));

/** height, bulk, shoulders, belly; hair (0 none 1 short 2 long 3 curls 4 cap 5 woolly hat 6 hood), sleeves (0 short 1 long), beard, the way he looks when he is only painted */
export const LOOKS = [
  [1.00, 1.00, 1.04, 0.01, 1, 0, 0, 0.15], [1.02, 1.10, 1.06, 0.04, 0, 1, 1, -0.2], [0.94, 0.90, 0.88, 0.00, 2, 0, 0, 0.1], [1.01, 1.04, 1.04, 0.02, 4, 1, 0, -0.1],
  [1.00, 1.05, 1.02, 0.02, 5, 1, 1, 0.2], [0.99, 1.24, 1.06, 0.08, 1, 0, 1, 0], [0.95, 0.96, 0.90, 0.01, 2, 1, 0, -0.15], [1.02, 1.06, 1.04, 0.01, 6, 1, 0, 0.1],
  [1.00, 0.96, 1.00, 0.00, 3, 0, 0, -0.2], [0.80, 0.86, 0.90, 0.00, 4, 0, 0, 0.1], [0.97, 1.08, 0.98, 0.07, 0, 1, 0, -0.05], [1.05, 0.94, 1.02, 0.00, 3, 1, 1, 0.2],
];
export const LOOK_DATA = new Float32Array(LOOKS.flat());
/** who comes how often: hardly any children, few in heavy coats */
export const MIX = [0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6, 7, 8, 8, 9, 10, 11, 11];

/** one person out of rings. Every vertex knows its bone (`part`), how far along (y) and how far out (x, z) it sits; the shader sets the bones. Parts: 0 trunk, 1 head, 2 hair, 3 peak, 4-5 upper arms, 6-7 forearms, 8-9 thighs, 10-11 shins, 12 scarf */
export function figure(): THREE.BufferGeometry {
  const P: number[] = [], N: number[] = [], K: number[] = [], I: number[] = [], put = (part: number, x: number, y: number, z: number, nx: number, ny: number, nz: number) => { const l = Math.hypot(nx, ny, nz) || 1; P.push(x, y, z); N.push(nx / l, ny / l, nz / l); K.push(part); return K.length - 1; };
  /** rings [along, rx, rz, forward], `len` metres long; a number instead of a ring closes the end with a point */
  const tube = (part: number, seg: number, len: number, rings: number[][], top?: number, foot?: number, shape?: (a: number, i: number, p: number[]) => void) => {
    const first = K.length; rings.forEach(([t, rx, rz, cz = 0], i) => {
      const a = rings[Math.max(0, i - 1)], b = rings[Math.min(rings.length - 1, i + 1)], slope = -((b[1] + b[2] - a[1] - a[2]) / 2) / Math.max(0.01, (b[0] - a[0]) * len);
      for (let k = 0; k < seg; k++) { const g = ((k + 0.5 * (seg % 4 ? 1 : 0)) / seg) * Math.PI * 2, c = Math.cos(g), s = Math.sin(g), p = [c * rx, t, s * rz + cz]; shape?.(g, i, p); put(part, p[0], p[1], p[2], c * rz, slope * Math.min(rx, rz), s * rx); }
    });
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < seg; k++) { const a = first + i * seg + k, b = first + i * seg + ((k + 1) % seg); I.push(a, a + seg, b, b, a + seg, b + seg); }
    const last = first + (rings.length - 1) * seg, end = rings[rings.length - 1], beg = rings[0]; if (top !== undefined) { const c = put(part, 0, top, end[3] ?? 0, 0, 1, 0); for (let k = 0; k < seg; k++) I.push(last + k, c, last + ((k + 1) % seg)); } if (foot !== undefined) { const c = put(part, 0, foot, beg[3] ?? 0, 0, -1, 0); for (let k = 0; k < seg; k++) I.push(first + k, first + ((k + 1) % seg), c); }
  };
  tube(0, 8, 0.56, [[-0.17, 0.168, 0.138], [0.26, 0.150, 0.112], [0.62, 0.176, 0.122], [0.85, 0.180, 0.106], [0.97, 0.112, 0.080], [1.04, 0.056, 0.057], [1.20, 0.052, 0.055, 0.01]]);
  tube(1, 8, 1, [[-0.118, 0.034, 0.036, 0.044], [-0.082, 0.061, 0.066, 0.026], [-0.015, 0.081, 0.092, 0.008], [0.055, 0.083, 0.098, -0.004], [0.106, 0.058, 0.072, -0.006]], 0.130, -0.128, (a, i, p) => { if (i === 2 && Math.sin(a) > 0.99) p[2] += 0.020; });      // a nose is one vertex
  tube(2, 8, 1, [[-0.045, 0.089, 0.098, -0.014], [0.055, 0.094, 0.108, -0.006], [0.114, 0.065, 0.079, -0.006]], 0.144, undefined, (a, i, p) => { const f = clamp01((Math.sin(a) + 0.35) / 0.9); if (i === 0) p[1] += 0.108 * f; if (i === 1) p[1] += 0.030 * f; });      // cut short over the forehead
  { const at = K.length; for (let i = 0; i < 4; i++) { const g = Math.PI * (0.24 + (0.52 * i) / 3), c = Math.cos(g), s = Math.sin(g); put(3, c * 0.088, 0.062, s * 0.100, 0, 1, 0.2); put(3, c * 0.082, 0.046, s * 0.100 + 0.066, 0, 1, 0.3); } for (let i = 0; i < 3; i++) { const a = at + i * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  for (const s of [0, 1]) {
    tube(4 + s, 4, 0.29, [[-0.10, 0.030, 0.030], [0.08, 0.057, 0.058], [0.62, 0.049, 0.050], [1.02, 0.042, 0.043]]);
    tube(6 + s, 4, 0.30, [[-0.02, 0.042, 0.043], [0.45, 0.038, 0.038], [0.82, 0.026, 0.027], [0.96, 0.042, 0.028], [1.16, 0.034, 0.020]], 1.24);
    tube(8 + s, 4, 0.44, [[-0.04, 0.062, 0.070], [0.36, 0.076, 0.084], [1.02, 0.060, 0.062]]);
    tube(10 + s, 4, 0.43, [[0, 0.060, 0.062], [0.84, 0.042, 0.046], [1.04, 0.050, 0.125, 0.060]], 1.12);
  }
  { const at = K.length, n = 12; for (let i = 0; i <= n; i++) for (const v of [-0.5, 0.5]) put(12, i / n, v, 0, 0, 0, 1); for (let i = 0; i < n; i++) { const a = at + i * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I); return g;
}

/** the sign of a club (as on its shirt) in a square from -1 to 1, soft enough not to flicker from afar */
export const CRESTS = ['bolt', 'wave', 'fade', 'chevron', 'halves', 'claw', 'mill', 'hive', 'dome'];
export const BASE = /* glsl */ `
${NAMES.map((k, i) => `#define ${k.toUpperCase()} ${i}.`).join('\n')}
float rnd(float n){ n = fract(n * .1031); n *= n + 33.33; n *= n + n; return fract(n); }
float drift(float n, float t){ float i = floor(t), f = t - i; return mix(rnd(n + mod(i, 64.) * 1.7), rnd(n + mod(i + 1., 64.) * 1.7), f * f * (3. - 2. * f)); }      // slow change of mind
float under(float x, float w){ return 1. - smoothstep(w - .07, w + .07, x); }`;
export const CREST = /* glsl */ `
float cell(vec2 q){ return max(abs(q.y) * .87 + abs(q.x) * .5, abs(q.x)); }      // of a honeycomb, standing on its tip
float crest(vec2 q, float k){
  if (k < .5) return under(abs(q.x - .5 * q.y + (q.y > 0. ? .2 : -.2)), .30 * (1. - .75 * abs(q.y))) * under(abs(q.y), .98);
  if (k < 1.5) return under(abs(abs(q.y - .2 * sin(q.x * 5.)) - .3), .12);
  if (k < 2.5) return under(q.y + .5 * rnd(dot(floor(q * 5.), vec2(1.7, 9.2))), .1);
  if (k < 3.5) return under(abs(abs(q.y + .3 - .7 * abs(q.x)) - .26), .11);
  if (k < 4.5) return 1. - under(q.x, 0.);
  if (k < 5.5) return under(abs(fract((q.x + q.y * .35) * 1.6) - .5), .16);
  if (k < 6.5) return under(min(abs(q.x + q.y), abs(q.x - q.y)), .30) * under(length(q), .92);
  if (k < 7.5) return under(abs(cell(q) - .72), .14) + under(cell(q), .30);
  return under(length(vec2(q.x, max(q.y + .30, 0.) * .85)), .84) * under(-q.y - .30, 0.) * (1. - .85 * under(abs(abs(q.x) - .30), .04)) + under(abs(q.y + .60), .13) * under(abs(q.x), .84);
}`;

/** joy = goal, glee = well done, grief = conceded, ache = so close, anger = the referee, song */
export type News = 'joy' | 'glee' | 'grief' | 'ache' | 'anger' | 'song';
/** how long it lasts: at least, and what the size of it (0..1) adds, in seconds */
const SPAN: Record<News, [number, number]> = { joy: [3, 9], glee: [0.9, 3], grief: [2.5, 8], ache: [1.2, 2.6], anger: [1, 2.6], song: [6, 14] }, num = (x: number) => x.toFixed(2);
/** in the order in which Mood.now counts them, from 1 */
export const NEWS = Object.keys(SPAN) as News[];

/** iA.z of somebody: his club, 0 or 1, and behind the point the lot of friends he has come with, 0..1 */
export const LOT = 0.4, belongs = (club: number, lot: number) => club + LOT * lot;
/** what goes on in a head: needs iP (feet) and iA (look, luck, club and lot, zeal). Friends share a rhythm and their swings of mood: from afar a stand of single men is a grey wall, one of lots is not */
export const MIND = /* glsl */ `
attribute vec3 iP; attribute vec4 iA;
uniform float uTime, uHome, uAway, uHold, uWave, uBrink; uniform vec3 uBall; uniform vec4 uNow[2], uWas[2];      // news: where (x, z), when, what
struct Mind { vec4 calm, news, w; };      // this, that, how far from one to the other, beat; w = how much the news has got hold of him, on his feet, how freely he moves (above 1: he jumps higher), how far he leans out towards the ball
float since(vec4 e, float far, float q){ bool lost = e.w >= 3. && e.w < 4.; float n = fract(e.w); return uTime - e.z - far / (e.w > 6. ? 26. : lost ? 58. : mix(90., 58., clamp(n * 5. - 2.5, 0., 1.))) - .04 - (lost ? (.26 + .30 * n) * smoothstep(0., .7, q) : 0.) - .5 * q * q; }      // it runs through the stand, whatever is big slowly enough to be seen, and some are quicker than others. Those who have conceded do not want to believe it at first, all but the quickest, and the more it hurts the longer
float way(vec2 at, int c){ float d = distance(iP.xz, at) * (.83 + .17 * sin(iP.x * .13 + at.y) * sin(iP.z * .17 - at.y)); return c == 0 ? d : min(d, 40.); }      // no circle: here a part of the stand is ahead, there one is behind, others for every place it comes from. The visitors are a single corner with its eyes on the same ball: a goal at the other end is no late news to them
vec2 span(float k){ return ${NEWS.map((k, i) => `${i + 1 < NEWS.length ? `k < ${i + 1}.5 ? ` : ''}vec2(${SPAN[k].map(num)})`).join(' : ')}; }
float owns(float s, float z){ return step(rnd(s * 61.7), .12 + .5 * z); }      // a scarf
float rung(float i, float s2, float s3, float own){ return i < .5 ? (s2 < .5 ? IDLE : FOLD) : i < 1.5 ? CLAP : i < 2.5 ? (s3 < .5 ? SING : own > .5 && s3 < .8 ? SCARF : CLAP) : s3 < .34 ? FISTS : s3 < .60 ? THROW : s3 < .82 ? SING : PRAY; }      // nobody jumps before it is in
Mind mind(){
  float s = iA.y, z = iA.w, lot = fract(iA.z) / ${LOT.toFixed(1)}, s1 = rnd(s * 71.3), s2 = rnd(s * 113.7), s3 = rnd(s * 37.9), s4 = rnd(s * 59.1), own = owns(s, z), will = .5 * z + .5 * s4; int c = int(iA.z + .5);
  // the match as such: the nearer the ball, the more he lives with it. First he claps, then he sings, then his hands are out in front of him
  float e = c == 0 ? uHome : uAway, close = 1. - smoothstep(14., 62., distance(iP.xz, uBall.xz)), swing = drift(lot * 31.1, uTime * .16 + lot * 40.) - .5; e += (e - .28) * .55 * close;
  float L = e * (.5 + .85 * z) + .30 * swing + .14 * (s1 - .5), up = smoothstep(-.07, .07, e + .16 * swing - (1.02 - 1.05 * z - .12 * s1));
  // a penalty: one after the other they get up, stop moving and hold their breath
  float h = smoothstep(.5 * s2, .5 * s2 + .5, uHold); L *= 1. - smoothstep(0., .5, h); up = mix(up, step(s1, .9), h);
  float r = clamp(L * 4.2 - .95, 0., 3.), i = floor(r), f = smoothstep(.3, .7, r - i), a = rung(i, s2, s3, own), b = rung(i + 1., s2, s3, own);
  if (h > .5) { b = s3 < .34 ? PRAY : s3 < .54 ? LINK : s3 < .63 ? HEAD : s3 < .80 ? FOLD : IDLE; f = smoothstep(.5, 1., h); }
  // news: the last one that has got to him and means something to him. While it takes hold of him he comes out of whatever the one before had him do. Friends notice it together. loose = the ball is still about in front of them, nobody has time for a chance that is gone
  Mind M; M.calm = vec4(a, b, f, uTime * (.75 + .5 * lot) + lot * 13. + .3 * s); M.news = vec4(CLAP, CLAP, 0., 0.); float q = .45 * s1 + .55 * lot, loose = clamp(uBrink * close * 3. - 1.35, 0., 1.), w = 0., busy = 0., feet = 1., high = 1., from = 1. - .9 * h; bool got = false;
  for (int j = 0; j < 2; j++) {
    vec4 n = j < 1 ? uNow[c] : uWas[c]; if (n.w < 1.) continue;
    float far = way(n.xy, c), t = since(n, far, q); if (t < 0.) continue;
    float k = floor(n.w), len = n.w - k; vec2 D = span(k); float T = (D.x + D.y * len) * (.75 + .35 * lot + .15 * s2), who = 1.;
    float x = CLAP, y = CLAP, m = 0., beat = uTime * (1.65 + .75 * lot) + lot * 17. + .25 * s, legs = 1., hop = 1.;
    if (k < 1.5) { if (will >= .24) { x = s3 < .86 || own < .5 ? JUMP : SCARF; if (s4 < .35 + .65 * len) y = FISTS; } m = smoothstep(.35, .65, drift(lot * 53.3, uTime * .6 + lot * 31.) + .4 * (s4 - .5) + .4 * (.9 - len)) * smoothstep(.9, 2., t); hop = 1. + (.5 + .35 * len) * (1. - smoothstep(1., 1.5 + 3.4 * len, t)); }      // a goal: at first they all jump as high as they can, then one lot jumps while the next one shakes its fists. The less it is worth, the sooner that is over and the more of them just clap
    else if (k < 2.5) { who = step(.42 - .34 * len, will); x = will > .55 ? FISTS : CLAP; m = smoothstep(.4, .7, t / T); legs = max(up, step(.45, will)); }      // well done
    else if (k < 3.5) { float a = .26 + .34 * len; x = s3 < a ? HEAD : s3 < a + .14 ? PRAY : s3 < .78 ? THROW : FOLD; y = will > .35 + .6 * len ? CLAP : s2 < .55 ? IDLE : FOLD; m = smoothstep(0., .9, t - .4 - 2.1 * len - 1.3 * (s4 + lot)); legs = mix(1., step(s4, .55), m); }      // conceded: hands on the head, or a wave of the hand if it hardly matters. Then they drop, then he drops, but the loudest clap their side on unless all is lost
    else if (k < 4.5) { float a = .3 + .5 * len; who = step(.7 - 1.2 * len, will); x = s3 < a ? HEAD : s3 < a + .16 ? THROW : s3 < a + .26 ? PRAY : CLAP; y = will > .62 && len > .4 ? FISTS : will > .36 ? CLAP : IDLE; m = smoothstep(0., .5, t - (.32 + .2 * lot) * T - far / 70.); legs = max(up, step(.2, will)); }      // so close, but hardly a word about a ball that was simply caught. From where it happened they pick themselves up again, one lot after the other: come on
    else if (k < 5.5) { who = step(.4, will + .3 * len); x = THROW; y = SING; m = smoothstep(.35, .65, drift(s * 43.9, uTime * .5 + s * 11.)); legs = max(up, step(.4, will)); }      // that was never
    else { // a song belongs to the whole block: one beat, running through the rows
      float g = floor(fract(n.z * .618) * 3.), row = dot(iP.xz, vec2(.031, .047)) + iP.y * .06; who = step(.52, z); x = s4 < .14 ? CLAP : g < .5 ? POGO : g < 1.5 ? LINK : own > .5 ? SCARF : SING; y = x; beat = uTime * (g < .5 ? 1.9 : .52) / (g > 1.5 ? .55 : 1.) - row + .06 * s + .08 * lot;
    }
    if (who < .5) continue;
    bool chance = k == 2. || k == 4.; if (chance) T *= 1. - .35 * clamp((far - 40.) / 70., 0., 1.);     // the further away, the less there was to see
    float grip = smoothstep(0., .26, t) * (1. - smoothstep(T, T + .9, t)); if (chance) grip *= 1. - loose * smoothstep(.5, 1., t);
    if (got) { busy = max(busy, grip); if (grip > .5) { M.calm = vec4(x, y, m, beat); up = legs; from = hop; } break; }
    got = true; M.news = vec4(x, y, m, beat); w = busy = grip; feet = legs; high = hop; if (t > .26) break;
  }
  // a goal is in the air: whoever sits near it sees it coming, one lot before the other, and leans out. Not on the news any more, and nobody moves for a penalty
  float lean = smoothstep(0., .35, uBrink * close - .10 - .22 * (s1 + lot)) * (.4 + .6 * s2) * (1. - busy) * (1. - h);
  float wv = uWave < 0. ? 0. : 1. - smoothstep(0., .035, abs(fract(atan(iP.z, iP.x) / 6.28318 - uWave) - .5)); if (wv > w) { M.news = vec4(JUMP, JUMP, 0., .5); w = wv; feet = 1.; }
  M.w = vec4(w, mix(up, feet, w), mix(from, high, w), lean); return M;
}`;

/** The choreography (tifo.ts knows when and where): what somebody holds up right now, asked by his body, painted or real, and by the card itself, so that no card is ever without hands. Needs BASE and uTime. Four parts of the ground, one vec4 of each: uShow = when the first begin, when they turn over to the second picture, when they take it down, 0 nothing 1 cards 2 scarves; uWay = seconds a metre that the wave takes from the middle outwards, along the stand and up the rows, and which way the stripes behind the crests lean, 0..3; uSpot = middle of its front row (x, z) and which way is right for whoever looks at it from the pitch; uArea = metres to either side, lowest and highest feet, how far its crests stand from the middle */
export const SHOW = /* glsl */ `
uniform vec4 uShow[4], uWay[4], uSpot[4], uArea[4]; uniform float uWide;
vec4 show(vec3 p, vec4 a){      // 0..1 from his belly to over his head, 0..1 turned over, metres he jumps with it, the part of the ground from 1 on
  bool guest = a.z > .5; if (!guest && p.z > -${SD.B.toFixed(1)} && abs(p.x) < ${SD.A.toFixed(1)}) return vec4(0.);
  int f = guest ? 3 : p.x < -${SD.A.toFixed(1)} ? 1 : p.x > ${SD.A.toFixed(1)} ? 2 : 0; vec4 S = uShow[f], W = uWay[f], A = uArea[f]; if (S.w < .5) return vec4(0.);
  float s = a.y, lot = fract(a.z) / ${LOT.toFixed(1)}, u = dot(p.xz - uSpot[f].xy, uSpot[f].zw), v = p.y - A.y; if (abs(u) > A.x || v < 0. || p.y > A.z || rnd(s * 47.3) > (S.w < 1.5 ? .94 : .68)) return vec4(0.);      // one or the other wants none of it, and after a goal a third of them would rather jump on
  // the wave gets to him, then he needs his moment, friends about the same one, and a few are fast asleep. Down it comes without any order at all
  float run = abs(u) * W.x + A.x * abs(W.y) + u * W.y + v * W.z, on = uTime - S.x, t = on - run - .3 * lot - .5 * rnd(s * 19.7) - .8 * step(.93, rnd(s * 67.1)), hop = 0.;
  float up = (smoothstep(0., .5, t) + .08 * sin(3.14159 * clamp(t * 2.5 - .9, 0., 1.))) * (1. - smoothstep(0., .8, uTime - S.z - 1.1 * lot - 1.4 * rnd(s * 83.9)));
  if (S.w < 1.5) { float x = mod(on, 5.) - (u + A.x) * .045; up *= 1. - .5 * step(5., on) * smoothstep(0., .25, x) * (1. - smoothstep(.25, .7, x)); }      // cards: every now and then somebody ducks his, and the next one, and the next
  else { up *= .4 + .6 * smoothstep(-.5, .4, sin(6.28318 * (on * .5 - run * .6))); hop = .15 * up * abs(sin(3.14159 * (uTime * 1.8 + lot * 13. + .15 * s))); }      // scarves: from the shoulders over their heads and down again, wave after wave
  return vec4(up, smoothstep(0., .45, uTime - S.y - .35 * run - .12 * lot - .2 * rnd(s * 29.3)), hop, float(f) + 1.);      // they turn over quicker than they got up: two pictures at once are none
}
float girth(float f){ return uShow[int(f - .5)].w > 1.5 ? .84 : uWide; }      // from hand to hand, metres; f = the last number of show()
vec3 hands(float up, float wide){ return vec3(.5 * wide - .01, mix(-.24, .52 - .15 * (wide - .5), up), mix(.36, .10, up)); }      // where they are, from the chest, the left one`;

/** what the floodlights leave of their light up there: the front rows have it all, under the upper tier it gets dim and cool. By day the sky and the sun on somebody who looks down at the pitch */
export const LAMPS = /* glsl */ `${STANDS}
vec3 lamps(vec3 p, float s){
  float k = sees(p) * (.92 + .08 * sin(atan(p.z, p.x) * 23.)); vec2 o = sign(p.xz) * max(abs(p.xz) - vec2(${ROOF.X.toFixed(1)}, ${ROOF.Z.toFixed(1)}), 0.);
  return (mix(vec3(.78, .90, 1.18), vec3(1.03, 1., .94), k) * k * uFlood + daylight(p + vec3(0., 1.2, 0.), normalize(vec3(-o.x, 1.1 * length(o) + .01, -o.y)))) * (.90 + .30 * rnd(s * 311.));
}`;
/** what he wears: needs MIND before it. iC = shirt and whose it is (0 his own, 1 the club's, 2 its second colour), iL = trousers, skin and hair */
export const DRESS = /* glsl */ `
attribute vec4 iC, iL; uniform vec3 uSkin[6], uHair[7], uC1, uC2, uC3, uD1, uD2, uD3; uniform vec2 uPat;
flat varying vec3 cSkin, cHair, cShirt, cLegs, cClub, cMark;${LAMPS}
float dress(){
  float s = iA.y, kind = floor(iC.a * 3. + .5), q = floor(iL.a * 255. + .5); bool away = iA.z > .5; vec3 a = away ? uD1 : uC1, b = away ? uD2 : uC2, g = lamps(iP, s);
  cSkin = uSkin[int(mod(q, 6.))] * g; cHair = uHair[int(floor(q / 6.))] * g; cLegs = iL.rgb * iL.rgb * g; cShirt = (kind < .5 ? iC.rgb * iC.rgb : (kind < 1.5 ? a : b) * iC.rgb) * g;
  cClub = a * g * .92; cMark = (kind > 1.5 ? a : b) * g; return kind;
}`;

/** the body: needs `position`, `normal`, `part` */
export const BODY = /* glsl */ `
attribute float part; uniform vec4 uAct[${NAMES.length * 5}], uLook[${LOOKS.length * 2}];
struct Pose { vec4 l, r, g; };      // left hand and lean, right hand and nod, then sway, hop, knees, scarf in the hands
Pose act(float a, float beat, float s, float live){
  int i = int(a + .5) * 5; vec4 A = uAct[i], B = uAct[i + 1], C = uAct[i + 2], D = uAct[i + 3], E = uAct[i + 4]; float ph = beat * E.w, o = sin(ph * 6.28319) * live, u = abs(sin(ph * 3.14159)) * live, k = D.w > 0. ? u : o;
  vec3 q = (vec3(rnd(s * 17.3), rnd(s * 29.1), rnd(s * 53.7)) * 2. - 1.) * E.z; Pose p; p.l = vec4(A.xyz + C.xyz * k + vec3(q.x, q.y, q.z * .5), A.w); p.r = vec4(B.xyz + D.xyz * k + vec3(-q.x, q.y * .6 + q.z * .4, q.z * .5), B.w); p.g = vec4(C.w * o, D.w * u, E.x * (1. - u), E.y); return p;
}
float left(float s){ return step(.5, rnd(s * 91.)); }      // half of them are left-handed
Pose turned(Pose p, float k){ if (k > .5) { vec3 h = p.l.xyz; p.l.xyz = p.r.xyz * vec3(-1., 1., 1.); p.r.xyz = h * vec3(-1., 1., 1.); } return p; }
Pose over(Pose a, Pose b, float k){ Pose p; p.l = mix(a.l, b.l, k); p.r = mix(a.r, b.r, k); p.g = mix(a.g, b.g, k); return p; }
/** knee or elbow between two ends, bent towards d */
vec3 joint(vec3 a, vec3 b, float l, float m, vec3 d){ vec3 w = b - a; float D = max(length(w), .02), x = clamp((D * D + l * l - m * m) / (2. * D), -l, l); w /= D; return a + w * x + normalize(d - w * dot(d, w)) * sqrt(max(l * l - x * x, .00001)); }
void bone(vec3 a, vec3 b, vec3 q, vec3 m, vec3 d, out vec3 at, out vec3 n){ vec3 w = normalize(b - a), x = normalize(cross(w, d)), y = cross(x, w); at = mix(a, b, q.y) + x * q.x + y * q.z; n = x * m.x + w * m.y + y * m.z; }
/** sets his joints and the skin around them. up = stands, turn = shoulders, look = head beyond them, both to his own left; high = how much taller he is than this very moment */
void body(Pose p, vec4 A, vec4 B, float up, float turn, float look, float s, out vec3 at, out vec3 n, out float high){
  vec3 q = position, m = normal, Z0 = vec3(sin(turn), 0., cos(turn)), H = vec3(p.g.x * .35, mix(.47, .93 - p.g.z, up) + p.g.y, mix(-.16, 0., up)), U = normalize(vec3(0., 1., 0.) + Z0 * p.l.w + vec3(Z0.z, 0., -Z0.x) * p.g.x), Z = normalize(Z0 - U * dot(Z0, U)), X = cross(U, Z), C = H + U * .50, K = H + U * .56;
  float side = mod(part, 2.) < .5 ? 1. : -1.; high = 1.43 - C.y; at = H; n = Z;
  if (part < .5) { q.xz *= A.y; q.x *= mix(1., A.z, smoothstep(.45, .8, q.y)); q.z += max(m.z, 0.) * A.w * smoothstep(-.1, .25, q.y) * (1. - smoothstep(.45, .75, q.y)); at = H + X * q.x + U * (q.y * .56) + Z * q.z; n = X * m.x + U * m.y + Z * m.z; }
  else if (part < 3.5) {
    float g = turn + look, low = 1. - smoothstep(-.04, .05, q.y); vec3 F = vec3(sin(g) * cos(p.r.w), -sin(p.r.w), cos(g) * cos(p.r.w)), Xh = normalize(vec3(F.z, 0., -F.x)), Uh = cross(F, Xh);
    if (part > 2.5) q *= step(3.5, B.x) * step(B.x, 4.5);
    else if (part > 1.5) { if (B.x < .5) q *= .84; else if (B.x > 1.5 && B.x < 2.5) { q.xz *= 1. + .10 * low; q.y -= .165 * low; } else if (B.x < 3.5 && B.x > 2.5) q *= 1.17; else if (B.x > 4.5 && B.x < 5.5) q = vec3(q.x * 1.05, max(q.y, -.01) * 1.14, q.z * 1.05); else if (B.x > 5.5) { q *= vec3(1.2, 1.13, 1.2); q.y -= .11 * low; } }
    at = K + U * .150 + Z * .018 + Xh * q.x + Uh * q.y + F * q.z; n = Xh * m.x + Uh * m.y + F * m.z;
  } else if (part < 7.5) {
    vec3 h = side > 0. ? p.l.xyz : p.r.xyz, S = C + X * (side * .172 * A.z) - U * .02, G = mix(C + X * h.x + U * h.y + Z * h.z, C + X * (side * .13) - U * .40 + Z * .34, (1. - up) * (1. - smoothstep(-.45, -.25, h.y))) - S; G = S + G * min(1., .582 / max(length(G), .001)); float front = smoothstep(.10, .18, h.z) * (1. - smoothstep(.22, .40, h.y)); vec3 E = joint(S, G, .29, .30, X * (side * mix(.9, .34, front)) - U * mix(.45, 1., front) - Z * mix(.35, .1, front));      // hands in front of him: elbows down, hands on or over his head: elbows out
    if (part < 5.5) { q.xz *= mix(1., 1.2, B.y); bone(S, E, q, m, vec3(.36, .18, .92), at, n); } else { q.xz *= mix(1., 1.2, B.y * step(q.y, .7)); bone(E, G, q, m, vec3(.36, .18, .92), at, n); }
  } else if (part < 11.5) { vec3 S = H + X * (side * .072), G = mix(vec3(side * .12, .09, .28), vec3(side * .11, .09 + p.g.y * .92, .02), up), E = joint(S, G, .44, .43, vec3(side * .12, .2, 1.)); q.xz *= A.y; if (part < 9.5) bone(S, E, q, m, vec3(.05, .2, .98), at, n); else bone(E, G, q, m, vec3(.05, .2, .98), at, n); }
  else { // the scarf: round his neck with both ends down his chest, or tight between his hands
    float a = q.x * 2. - 1., k = max(0., abs(a) - .56) / .44, sg = a < 0. ? -1. : 1., v = q.y; vec3 w = k > 0. ? K + X * (sg * .062 + v * .072) + Z * (.112 * A.y + .02 * k + A.w * k) + U * (.03 - .27 * k) : K + U * (.045 + v * .078) + X * (sin(a / .56 * 2.6) * .088) - Z * (cos(a / .56 * 2.6) * .088);
    vec3 L = C + X * p.l.x + U * p.l.y + Z * p.l.z, R = C + X * p.r.x + U * p.r.y + Z * p.r.z; float wave = sin(q.x * 13. + s * 40. + uFlap) * .030 + sin(q.x * 27. - uFlap * 1.7) * .010; vec3 t = mix(L, R, q.x) + U * (v * .17 - .06 * sin(q.x * 3.1416)) + Z * (.03 + wave * (1.2 - v));
    at = mix(w, t, p.g.w); n = normalize(Z + X * (cos(q.x * 13. + s * 40. + uFlap) * .75 * p.g.w) + U * .25);
  }
}
/** floodlights from above and across; between the shoulders of the others it is dark */
float glow(vec3 n, float y){ return (.25 + .72 * max(0., dot(n, vec3(.28, .84, .46))) + .22 * max(0., dot(n, vec3(-.66, .52, .54)))) * mix(.30, 1., smoothstep(.45, 1.34, y)); }`;

/** which of his colours is here: 0 skin, 1 hair, 2 cloth, 3 trousers, 4 club, 5 shoes, 6 the sign on the shirt; l gets darker in eyes and an open mouth */
export const SPOT = /* glsl */ `
float spot(float part, vec3 q, vec4 B, float shout, float pat, inout float l){
  if (part < .5) { if (q.y > 1.02) { l *= .64; return 0.; } return q.z > .02 && crest(vec2(q.x / .155, (q.y - .55) / .33), pat) > .5 ? 6. : 2.; }
  if (part < 1.5) {
    float front = step(.03, q.z), ax = abs(q.x); l *= 1. - .60 * front * (1. - smoothstep(.009, .021, length(vec2(ax - .031, (q.y - .014) * 1.3)))); l *= 1. - .72 * front * shout * (1. - smoothstep(.013, .025, length(vec2(ax, (q.y + .066) * .75))));
    return B.z > .5 && q.z > -.03 && q.y < -.035 + .5 * max(0., ax - .035) && length(vec2(ax, (q.y + .066) * 1.4)) > .021 ? 1. : 0.;
  }
  if (part < 3.5) { if (part > 2.5) l *= .82; return B.x < 3.5 ? 1. : B.x < 5.5 ? 4. : 2.; }
  if (part < 5.5) return B.y < .5 && q.y > .66 ? 0. : 2.;
  if (part < 7.5) return B.y > .5 && q.y < .84 ? 2. : 0.;
  if (part < 9.5) return 3.;
  if (part < 11.5) return q.y > .88 ? 5. : 3.;
  return 4.;
}`;

/** where w is on the screen, and nowhere if he stands in the way of a lens in the stand. tall = how high he reaches above his feet, metres: nobody is ever cut in half */
const FLAP = '#define uFlap (uTime * 4.2)', up = (tall: number) => `gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); if (inWay(iP + vec3(0., ${tall.toFixed(1)}, 0.))) gl_Position = vec4(2., 2., 2., 0.);`;
/** the same for a man and what he holds over his head */
export const MAN = up(2.4);

/** frames of the atlas: act, moment of its swing, on his feet */
export const FRAMES: [Act, number, number][] = [['idle', 0, 0], ['clap', 0.1, 0], ['idle', 0.1, 1], ['fold', 0, 1], ['clap', 0.25, 1], ['clap', 0.75, 1], ['sing', 0.75, 1], ['sing', 0.25, 1], ['scarf', 0.75, 1], ['scarf', 0.25, 1], ['jump', 0.08, 1], ['jump', 0.5, 1], ['fists', 0.3, 1], ['head', 0, 1], ['pray', 0, 1], ['throw', 0.25, 1]];
/** metres across and up that one cell of the atlas shows, and how far below the feet it begins */
export const CELL = { w: 1.38, h: 2.26, y: 0.10 };

/** paints everybody in every frame into the atlas with a single call. First pass: light on skin, hair and shirt. Second: on trousers, club colours, sign */
export const BAKE = {
  vertex: `${BASE}\n#define uFlap 0.\n${BODY}
    attribute vec4 iB; attribute float iUp; varying vec3 vQ; varying float vL; flat varying vec4 vB; flat varying vec3 vK; varying vec2 vAt;
    void main(){ int l = int(iB.y + .5) * 2; vec4 A = uLook[l], B = uLook[l + 1]; Pose p = act(iB.z, iB.w, .013 + iB.y * .083, 1.); p.g.y = 0.; vec3 at, n; float hi; body(p, A, B, iUp, B.w * .4, B.w, .3, at, n, hi); vL = glow(n, at.y + hi); vQ = position; vB = B; vK = vec3(part, step(p.r.w, -.1), p.g.w);
      vAt = vec2(at.x / ${CELL.w.toFixed(2)} + .5, (at.y - at.z * .10 + ${CELL.y.toFixed(2)}) / ${CELL.h.toFixed(2)}); gl_Position = vec4((vec2(iB.x, iB.y) + vAt) / vec2(${FRAMES.length}., ${LOOKS.length}.) * 2. - 1., -at.z * .5, 1.); }`,
  fragment: `${BASE}\n${CREST}\n${SPOT}
    uniform float uPass; varying vec3 vQ; varying float vL; flat varying vec4 vB; flat varying vec3 vK; varying vec2 vAt;
    void main(){ if (vAt.x < 0. || vAt.x > 1. || vAt.y < 0. || vAt.y > 1.) discard; float l = vL, k = spot(vK.x, vQ, vB, vK.y, 0., l); if (vK.x > 11.5) { float b = step(.5, fract(vQ.x * 5. + .25)); if (vK.z > .5) k = b > .5 ? 6. : 4.; else l *= mix(1., .55, b); } l = min(l * .72, 1.);
      gl_FragColor = uPass < .5 ? vec4(k < .5 ? l : 0., k > .5 && k < 1.5 ? l : 0., k > 1.5 && k < 2.5 ? l : 0., 1.) : vec4(k > 2.5 && k < 3.5 ? l : k > 4.5 && k < 5.5 ? l * .35 : 0., k > 3.5 && k < 4.5 ? l : 0., k > 5.5 ? l : 0., 1.); }`,
};

/** the painted ones: a card that turns to the lens. Whoever stands in the first rows of a block that is real right now stays away (iS = block, row; uReal = 1 for such a block) */
export const cards = (blocks: number) => ({
  vertex: `${BASE}\n${MIND}\n${SHOW}\n${DRESS}${IN_WAY}
    attribute vec4 iS; uniform vec4 uAct[${NAMES.length * 5}], uLook[${LOOKS.length * 2}]; uniform float uReal[${blocks}]; uniform float uFlashes, uRows; varying vec2 vU; flat varying float vFlash, vMist;
    void main(){
      Mind M = mind(); float s = iA.y; vec4 N = M.w.x > .5 ? M.news : M.calm; float a = N.z < .5 ? N.x : N.y, up = step(.5, M.w.y); int i = int(a + .5) * 5; float ph = N.w * uAct[i + 4].w, o = sin(ph * 6.28319), u = abs(sin(ph * 3.14159)), k = o > 0. ? 1. : 0., v = u > .5 ? 1. : 0.;
      float f = up < .5 ? (a > 1.5 && a < 2.5 ? 1. : 0.) : a < .5 ? 2. : a < 1.5 ? 3. : a < 2.5 ? 5. - k : a < 3.5 ? 6. + k : a < 4.5 ? 8. + k : a < 5.5 ? 10. + v : a < 6.5 ? 12. : a < 7.5 ? 13. : a < 8.5 ? 14. : a < 9.5 ? 15. : a < 10.5 ? 2. : 4. + v;
      vec4 T = show(iP, iA); if (T.x > .1) { f = T.x > .45 ? 11. : 4.; up = 0.; M.w.w = 0.; }      // both hands up, and he keeps still under it unless show() says otherwise
      float kind = dress(); if (f > 7.5 && f < 9.5) cMark = (iA.z > .5 ? uD2 : uC2) * lamps(iP, s); else { if (kind < .5) cMark = cShirt; if (owns(s, iA.w) < .5) cClub = cShirt; }
      if (T.x > .45) { cSkin *= .74; cHair *= .74; cShirt *= .90; }      // what is over his head keeps the light off his face
      int l = int(iA.x + .5) * 2; float big = uLook[l].x * (.97 + .06 * rnd(s * 83.)), flip = rnd(s * 91.) > .5 ? -1. : 1., free = M.w.z * up; vU = vec2((f + .5 + position.x * flip * .97) / ${FRAMES.length}., (iA.x + mix(.004, .996, position.y)) / ${LOOKS.length}.);
      vec2 d = normalize(cameraPosition.xz - iP.xz), b = normalize(uBall.xz - iP.xz) * .55; vec3 w = iP + vec3(d.y, 0., -d.x) * (position.x * .97 * ${CELL.w.toFixed(2)} * big + uAct[i + 2].w * o * free * position.y * 1.5) + vec3(0., (position.y * ${CELL.h.toFixed(2)} - ${CELL.y.toFixed(2)}) * big + uAct[i + 3].w * u * free + T.z * big, 0.) + vec3(b.x, -.12, b.y) * (M.w.w * position.y);
      vMist = mist(iP); vFlash = step(1. - uFlashes * .0022 * (.3 + .7 * uFlood), rnd(mod(floor(uTime * 9.), 97.) * 1.73 + s * 517.3)); ${MAN}
      if (iS.x > .5 && iS.y < uRows - .5 && uReal[int(iS.x + .5) - 1] > .5) gl_Position = vec4(2., 2., 2., 0.);
    }`,
  fragment: `uniform sampler2D uCol, uMask; uniform float uPow; uniform vec3 uHaze; varying vec2 vU; flat varying vec3 cSkin, cHair, cShirt, cLegs, cClub, cMark; flat varying float vFlash, vMist;
    void main(){
      vec4 t = texture2D(uCol, vU), k = texture2D(uMask, vU); float a = clamp((t.a - .5) / max(fwidth(t.a), .0001) + .5, 0., 1.); vec2 q = fract(vU * vec2(${FRAMES.length}., ${LOOKS.length}.)); float fl = vFlash * (1. - smoothstep(0., .12, length((q - vec2(.5, .72)) * vec2(1., 1.7)))); if (a < .1 && fl < .02) discard;
      vec3 o = (cSkin * t.r + cHair * t.g + cShirt * t.b + cLegs * k.r + cClub * k.g + cMark * k.b) / max(t.a, .05) * 1.39; gl_FragColor = vec4(mix(o * uPow, uHaze, vMist) + vec3(4.6, 5., 5.8) * fl, max(a, step(.02, fl)));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** the real ones */
export const PERSON = {
  vertex: `${BASE}\n${FLAP}\n${MIND}\n${SHOW}\n${DRESS}\n${BODY}${IN_WAY}
    attribute float iF; varying vec3 vQ; varying float vL; flat varying float vMist; flat varying vec4 vB, vK;
    void main(){
      Mind M = mind(); float s = iA.y, live = min(M.w.z, 1.); Pose p = act(M.calm.x, M.calm.w, s, live); if (M.calm.z > 0.) p = over(p, act(M.calm.y, M.calm.w, s, live), M.calm.z);
      if (M.w.x > 0.) { Pose q = act(M.news.x, M.news.w, s, 1.); if (M.news.z > 0.) q = over(q, act(M.news.y, M.news.w, s, 1.), M.news.z); p = over(p, q, M.w.x); } p = turned(p, left(s)); p.g.y *= max(M.w.z, 1.); p.l.w += .42 * M.w.w;
      vec4 T = show(iP, iA); float held = smoothstep(.02, .2, T.x); if (held > 0.) { vec3 h = hands(T.x, girth(T.w)); Pose q; q.l = vec4(h, -.03); q.r = vec4(-h.x, h.yz, -.10); q.g = vec4(0., T.z, 0., 0.); p = over(p, q, held); M.w.y = mix(M.w.y, 1., held); }      // on his feet, both hands at the edges of it
      int l = int(iA.x + .5) * 2; vec4 A = uLook[l], B = uLook[l + 1]; float shout = clamp(p.r.w * -7., 0., 1.);
      // his eyes are on the ball, his shoulders follow his eyes
      vec2 d = uBall.xz - iP.xz; float sf = sin(iF), cf = cos(iF), yaw = clamp(atan(d.x * cf - d.y * sf, d.x * sf + d.y * cf), -1.1, 1.1) * .85 + .4 * (drift(s * 97.1, uTime * .3 + s * 19.) - .5); p.r.w += atan(iP.y + 1.5 - uBall.y, length(d)) * .7; yaw *= 1. - .8 * held;
      vec3 at, n; float hi, kind = dress(); body(p, A, B, M.w.y, yaw * .4, yaw * .6, s, at, n, hi); if (part > 11.5) at = mix(vec3(0., 1., 0.), at, owns(s, iA.w));
      vL = glow(n, at.y + hi) * (1. - .30 * smoothstep(.45, .9, T.x) * smoothstep(1.2, 1.5, at.y)); at *= A.x * (.97 + .06 * rnd(s * 83.)); vec3 w = iP + vec3(at.x * cf + at.z * sf, at.y, at.z * cf - at.x * sf); vMist = mist(iP); vQ = position; vB = B; vK = vec4(part, kind, shout, iA.z > .5 ? uPat.y : uPat.x); ${MAN}
    }`,
  fragment: `${BASE}\n${CREST}\n${SPOT}
    uniform float uPow; uniform vec3 uHaze; varying vec3 vQ; varying float vL; flat varying float vMist; flat varying vec4 vB, vK; flat varying vec3 cSkin, cHair, cShirt, cLegs, cClub, cMark;
    void main(){
      float l = vL, k = spot(vK.x, vQ, vB, vK.z, vK.w, l); vec3 c = cShirt; if (k < .5) c = cSkin; else if (k < 1.5) c = cHair; else if (k > 5.5) c = vK.y > .5 ? cMark : cShirt; else if (k > 4.5) c = cLegs * .35; else if (k > 3.5) c = vK.x < 11.5 ? cClub : mix(cClub, cMark, under(abs(fract(vQ.x * 5.) - .5), .25)) * (1. - .35 * smoothstep(.36, .5, abs(vQ.y))); else if (k > 2.5) c = cLegs;
      if (k > 1.5 && vK.x < 11.5) { l *= .95 + .07 * sin(vQ.y * 27. + vQ.x * 31. + cLegs.r * 900.); if (vK.x < .5 && vK.y < .5 && vB.y > .5 && vQ.z > 0. && abs(vQ.x) < .007) l *= .6; }      // folds, and a zip down the jacket
      gl_FragColor = vec4(mix(c * l * uPow, uHaze, vMist), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

/** big flags on poles. The faster the pole swings the further the cloth flies; when nobody dares to breathe it hangs down in folds */
export const FLAG = {
  vertex: `${BASE}\n${LAMPS}${IN_WAY}
    attribute float part, iF; attribute vec3 iP; attribute vec4 iA; uniform float uTime; uniform vec2 uLift, uTurn, uPat; uniform vec3 uC1, uC2, uC3, uD1, uD2, uD3; varying vec2 vU; varying float vL; flat varying float vMist; flat varying vec3 ca, cb, cc, vK;
    vec3 cloth(vec2 q, float fly, float t, float s){ float g = abs(fly), hang = 1. - g, x = q.x; return vec3(1.95 * x * (fly + .15 * hang * fly / (g + .1)), 1.25 * q.y - 1.5 * x * hang * hang - .10 * x * x, (.075 * sin(x * 19. + q.y * 2.) * hang * min(1., x * 4.) + x * (.08 + .17 * g) * sin(x * 6.8 - t * 6.1 + q.y * 1.7 + s * 9.) + .055 * x * sin(x * 15. - t * 10.7 + q.y * 5.))); }
    void main(){
      bool away = iA.y > .5; float s = iA.x, lift = away ? uLift.y : uLift.x, ph = (away ? uTurn.y : uTurn.x) * (.8 + .4 * rnd(s * 7.7)) + s * 9., a = lift * .75 * sin(ph * 6.28319) + .10 * sin(uTime * .7 + s * 30.), v = lift * 1.5 * cos(ph * 6.28319), fly = -v / (abs(v) + .26), b = lift * .30 * sin(ph * 12.56637); ca = away ? uD1 : uC1; cb = away ? uD2 : uC2; cc = away ? uD3 : uC3;
      vec3 p, n = vec3(0., 0., 1.); if (part > .5) p = vec3(position.x, position.y * 2.5, position.z); else { p = cloth(position.xy, fly, uTime, s); vec3 e = cloth(position.xy + vec2(.03, 0.), fly, uTime, s) - p, f = cloth(position.xy + vec2(0., .05), fly, uTime, s) - p; n = normalize(cross(e, f)); n *= n.z < 0. ? -1. : 1.; p.y += 1.85; }
      p *= iA.w; p = vec3(p.x * cos(a) + p.y * sin(a), p.y * cos(a) - p.x * sin(a), p.z + p.y * sin(b)); p.y += 1.0 + .55 * smoothstep(0., .3, lift); vL = .16 + 1.22 * max(0., dot(n, vec3(.42, .60, .60)));
      float sf = sin(iF), cf = cos(iF); vec3 w = iP + vec3(p.x * cf + p.z * sf, p.y, p.z * cf - p.x * sf), g = lamps(iP, .4); ca *= g; cb *= g; cc *= g; vMist = mist(iP); vU = position.xy; vK = vec3(part, iA.z, away ? uPat.y : uPat.x); ${up(4.3)}
    }`,
  fragment: `${BASE}\n${CREST}
    uniform float uPow; uniform vec3 uHaze; varying vec2 vU; varying float vL; flat varying float vMist; flat varying vec3 ca, cb, cc, vK;
    void main(){
      vec2 q = vec2(vU.x * 2. - 1., vU.y * 2.); vec3 c = ca; float d = vK.y;
      if (vK.x > .5) c = vec3(.10); else if (d < .5) c = mix(ca, cb, crest(q * vec2(1.7, 1.15), vK.z)); else if (d < 1.5) { c = mix(cb, ca, under(abs(q.y), .40)); c = mix(c, cc, under(abs(abs(q.y) - .47), .02)); } else if (d < 2.5) { float g = q.x * .8 + q.y; c = mix(ca, cb, under(g, 0.)); c = mix(c, cc, under(abs(g), .05)); } else { c = mix(cb, ca, crest(q * vec2(1.7, 1.15), vK.z)); c = mix(c, ca, 1. - under(max(abs(q.x), abs(q.y)), .84)); }
      float hem = min(min(vU.x, 1. - vU.x), .5 - abs(vU.y)); gl_FragColor = vec4(mix(c * vL * mix(.70, 1., smoothstep(0., .05, hem)) * uPow, uHaze, vMist), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

/** painted bed sheets tied to the front wall: they sag between their cords and breathe */
export const SHEET = {
  vertex: `${STANDS}
    attribute vec3 sheet; uniform float uTime; varying vec2 vU; varying float vL; varying vec3 vG; varying float vMist; void main(){ vU = uv; vec2 q = sheet.xy; float s = sheet.z, tie = abs(sin(q.x * 12.566)), a = .055 * tie * (1. - q.y) + .020 * sin(q.x * 21. - uTime * 1.3 + s * 4.) * (1.1 - q.y), da = .020 * 21. * cos(q.x * 21. - uTime * 1.3 + s * 4.) * (1.1 - q.y) / 9.2 + .055 * 12.566 * cos(q.x * 12.566) * sign(sin(q.x * 12.566)) * (1. - q.y) / 9.2; vec3 p = position + normal * a; p.y -= .045 * tie * q.y; vL = .80 + 2.4 * da - .20 * (1. - q.y); vG = vec3(.50 * uFlood) + .8 * daylight(p, normal); vMist = mist(p); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
  fragment: `uniform sampler2D uMap; uniform float uPow; uniform vec3 uHaze; varying vec2 vU; varying float vL; varying vec3 vG; varying float vMist; void main(){ gl_FragColor = vec4(mix(texture2D(uMap, vU).rgb * vL * vG * uPow, uHaze, vMist), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

// ------------------------------------------------------------------ what the stands get to know
const RANK: Record<News, number> = { joy: 5, grief: 5, ache: 3, glee: 2, anger: 2, song: 1 };
/** seconds that most of them live with it, and how long nothing smaller gets through to them */
const lasts = (k: News, much: number) => SPAN[k][0] + SPAN[k][1] * much, deaf = (k: News, much: number) => (k === 'song' ? 0 : 0.45 * lasts(k, much));
export type Match = Pick<Sim, 'ball' | 'score' | 'so' | 'lastShot' | 'now'>;
/** What a goal is worth to those who have scored it and to those who have conceded it, by the lead it leaves: still two behind, one behind, level, ahead, two ahead, more */
const WORTH = [[0.4, 0.4], [0.6, 0.5], [0.75, 0.65], [0.9, 0.75], [0.75, 0.6], [0.55, 0.45]], worth = (lead: number, late: boolean) => (late && (lead === 0 || lead === 1) ? [0.95, 0.95] : WORTH[clamp(lead + 2, 0, 5)]);
/** where either side is loudest and has its flags: behind the left goal, and in the corner of the visitors */
const LOUD = [{ x: -66, z: 0 }, { x: 56, z: -38 }];

/** Both sides of the ground, the home end first. Turns what happens on the pitch into news, and between two pieces of news somebody starts a song */
export class Mood {
  /** x, z, when, kind + how much of it (0..1), for both sides: straight into the shader */ now = new Float32Array(8); was = new Float32Array(8); home = 0.3; away = 0.3; hold = 0; /** a goal is in the air at the end where the ball is, 0..1 */ brink = 0; lift = [0.3, 0.3]; turn = [0, 0]; t = 0; /** these are the last minutes, or extra time after them */ late = false; private rest = 9; private R = new Rng(1907); /** way = seconds until it has got to the flags */ private last: { k: News; n: number; t: number; way: number }[] = [{ k: 'song', n: 0, t: -99, way: 0 }, { k: 'song', n: 0, t: -99, way: 0 }];
  /** everything that was is forgotten: another match */
  calm() { this.now.fill(0); this.was.fill(0); this.hold = this.brink = 0; this.home = this.away = 0.3; this.rest = 9; this.late = false; for (const l of this.last) { l.k = 'song'; l.t = -99; } }
  /** `side` hears of it; much = 0..1, the more the longer. False when they have ears for something bigger */
  tell(side: number, k: News, much: number, x: number, z: number): boolean {
    const l = this.last[side], age = this.t - l.t; if (age < deaf(l.k, l.n) && RANK[k] < RANK[l.k]) return false; if (age < 0.8 && k === l.k) return false;
    const o = side * 4, n = Math.min(0.95, Math.max(0.05, much)); this.was.set(this.now.subarray(o, o + 4), o); this.now.set([x, z, this.t, NEWS.indexOf(k) + 1 + n], o); l.k = k; l.n = n; l.t = this.t; l.way = Math.min(side ? 40 : 200, hypot(x - LOUD[side].x, z - LOUD[side].z)) / 62; return true;
  }
  /** what one event of the match means to them. Whatever makes one end jump makes the other one sink */
  hear(e: Ev, S: Match) {
    const x = S.ball.x, z = S.ball.z, split = (t: number, a: News, n: number, b: News, m: number) => { this.tell(t, a, n, x, z); this.tell(1 - t, b, m, x, z); }, /** a chance weighs more when there will hardly be another one */ more = this.late && Math.abs(S.score[0] - S.score[1]) < 2 ? 0.2 : 0;
    switch (e.e) {
      case 'goal': { const [n, m] = worth(S.score[e.team] - S.score[1 - e.team], this.late); split(e.team, 'joy', n, 'grief', m); break; }
      case 'so': if (e.ok) split(e.team, 'joy', 0.05, 'ache', 0.3); else split(e.team, 'ache', 0.7, 'joy', 0.05); break;
      case 'sowin': split(e.team, 'joy', 0.95, 'grief', 0.95); break;
      case 'miss': if (!S.so && (e.close || e.pen)) split(e.by.team, 'ache', e.pen ? 0.9 : 0.55 + more, 'glee', e.pen ? 0.9 : 0.25 + more); break;
      case 'post': if (!S.so && S.lastShot) split(S.now - S.lastShot.t < 4 ? S.lastShot.by.team : S.ball.lastTeam /* a cross, long after the last shot */, 'ache', 0.7 + more, 'glee', 0.2 + more); break;
      case 'save': if (!S.so && e.by) { const easy = e.caught && !e.hot, great = e.hot || e.kind === 'top' || e.kind === 'tip'; split(e.by.team, 'ache', easy ? 0.1 : (great ? 0.7 : 0.5) + more, 'glee', easy ? 0.15 : (great ? 0.75 : 0.55) + more); } break;
      case 'block': if (!S.so) this.tell(e.p.team, 'glee', 0.2, x, z); break;
      case 'beat': this.tell(e.p.team, 'glee', 0.3, x, z); break;
      case 'foul': this.tell(e.on.team, 'anger', 0.2 + 0.6 * e.sev, x, z); break;
      case 'card': if (e.card === 2) split(e.p.team, 'anger', 0.95, 'glee', 0.8); else this.tell(1 - e.p.team, 'glee', 0.25, x, z); break;
      case 'offside': this.tell(e.team, 'anger', 0.25, x, z); break;
      case 'set': if (e.kind === 'penalty' && !S.so) split(e.team, 'glee', 0.8, 'anger', 0.9); else if (e.kind === 'corner') this.tell(e.team, 'glee', 0.15, x, z); break;
      case 'lastminute': this.late = true; this.sing(0, 0.9); this.sing(1, 0.9); break;
      case 'phase': if (e.p === 'kickoff') { this.sing(0, 0.6); this.sing(1, 0.5); } else if (e.p === 'full') { const w = S.so && S.so.won >= 0 ? S.so.won : S.score[0] === S.score[1] ? -1 : S.score[0] > S.score[1] ? 0 : 1; if (w >= 0) split(w, 'joy', 0.95, 'grief', 0.95); } break;
    }
  }
  /** songs begin where the loudest stand */
  sing(side: number, much: number) { return this.tell(side, 'song', much, LOUD[side].x, LOUD[side].z); }
  /** home and away: how much the match itself excites them, 0..1; hold = 1 while everybody waits for a penalty; ball = where it is. Where it will end nobody up there knows, so nothing here asks for it: close to a goal and one side hoping for a lot more than the other is all there is to see */
  step(dt: number, t: number, home: number, away: number, hold: number, ball: { x: number; z: number }) {
    const danger = smooth(34, 14, hypot(F.HX - Math.abs(ball.x), ball.z)) * smooth(0.08, 0.24, Math.abs(home - away)) * (1 - hold); this.brink = damp(this.brink, danger, danger > this.brink ? 4 : 1.3, dt);
    this.t = t; this.home = damp(this.home, clamp01(home), 2.4, dt); this.away = damp(this.away, clamp01(away), 2.4, dt); this.hold = damp(this.hold, hold, hold > this.hold ? 1.5 : 7, dt); if (dt <= 0) return;
    if (hold < 0.5 && this.last.every((l) => t - l.t > 9) && Math.max(this.home, this.away) < 0.62 && (this.rest -= dt) < 0) { this.rest = 7 + 12 * this.R.next(); this.sing(this.R.chance(0.7) ? 0 : 1, this.R.range(0.2, 0.7)); }
    for (const s of [0, 1]) { const l = this.last[s], age = t - l.t - l.way, on = age < lasts(l.k, l.n), e = s ? this.away : this.home, to = age < 0 ? this.lift[s] : on && l.k === 'joy' ? 1 : on && l.k === 'grief' ? 0.02 : (on && l.k === 'song' ? 0.68 : 0.16 + 0.55 * e) * (1 - 0.95 * this.hold); this.lift[s] = damp(this.lift[s], to, 2.2, dt); this.turn[s] = (this.turn[s] + dt * (0.22 + 0.55 * this.lift[s])) % 4096; }
  }
}
