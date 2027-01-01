import * as THREE from 'three';
import { clamp01, damp } from '../core/math.ts';

/*
 * The last attack of a close match, as the LED boards tell it. They take on the dark colour of whoever attacks, and dark golden arrows run round the ground on both sides: from behind his own goal along the touchlines to the one he attacks.
 * In between stands what it is, always in the same places, so that a lens on its way with the ball passes a sign now and then and nothing written ever moves behind the ball. Behind the goals there is no sign and little light: whoever looks there looks at the ball.
 */

/** metres from one sign to the next, and how wide the picture of a sign is; metres from arrow to arrow, three of them and a gap */
const GAP = 27, SIGN = 9, STEP = 4;
/** seconds until the light has come round the ground, and until all of it is gone */
const ROUND = 0.8, GONE = 0.4;
/** arrows a second that pass a lamp when the ball is in front of the goal, and how many at the most. Three flashes a second are too many for some eyes: this stays well below, also while the light comes and goes.
 *  With MOST it is more than a second from one arrow to the next. The light itself is a flash as well, so the arrows stand until it has come round, and only then set off */
const PACE = 1.2, MOST = 0.95;
/** the colour of a club gets as dark as this (luminance), or half as bright as its shirt: gold can be read on it, and next to it the ball stays the brightest thing */
const DARK = 0.09;

/** Goes over an advertisement `ad`; v = height on the board, 0..1. ring = the ground the boards stand round: half its straight sides, x and z, and the radius of its corners. Needs vW */
export const LASTLIGHT = /* glsl */ `
uniform vec4 uLast; uniform vec3 uLastC; uniform sampler2D uLastT;      // how far it has come round the ground and how much of it there is, 0..1, the end he attacks, +1 or -1, arrows that have gone by
vec3 lastBall(vec3 ad, float v, vec3 ring){
  if (uLast.y <= 0.) return ad;
  vec2 q = abs(vW.xz), k = max(q - ring.xy, 0.); float rim = ring.x + ring.y + 1.5708 * ring.z;
  float p = sign(vW.x) * uLast.z * (q.y > ring.y ? min(q.x, ring.x) + ring.z * atan(k.x, k.y) : rim - q.y);      // metres along the boards: -rim behind his own goal, 0 at the halfway line, rim behind the other one
  float come = mix(-rim, rim + 24., uLast.x) - p, run = .5 + .5 * cos(6.2832 * (p / 48. - .25 * uLast.w));      // a slow swell runs ahead of the arrows
  float f = (p + 1.7 * abs(v - .5)) / ${STEP.toFixed(1)} - uLast.w, e = clamp(fwidth(f), .02, 1.), t = fract(f), n = mod(floor(f), 4.);
  float arrow = mix(smoothstep(0., e, t) * (1. - smoothstep(.45, .45 + e, t)), .45, smoothstep(.25, .6, e)) * step(n, 2.5) * (.5 + .25 * n);      // the first of three is the brightest. Too far away to be told apart they are one even light
  vec3 gold = vec3(.80, .42, .05), c = uLastC * (.6 + .5 * v + .3 * run);
  c = mix(c, gold * (.5 + .3 * run), arrow * (1. - .6 * smoothstep(rim - 18., rim - 9., abs(p))));
  float mid = (floor(p / ${GAP.toFixed(1)}) + .5) * ${GAP.toFixed(1)}, u = (p - mid) * (vW.z < 0. ? uLast.z : -uLast.z) / ${SIGN.toFixed(1)};      // people read the same way all round the ground, the arrows run against it on one side
  vec2 s = texture2D(uLastT, vec2(u + .5, v)).rg * step(abs(u), .5) * step(abs(mid), rim - ${SIGN.toFixed(1)});
  c = mix(mix(c, uLastC * .15, s.g), vec3(1., .74, .30), s.r);
  c += gold * (1. - smoothstep(8., 24., come));      // golden from its very edge: a bright advertisement goes straight over into it. Dark in between would be one more flash
  return mix(ad, c, uLast.y * smoothstep(0., 4., come));
}`;

/** whose attack it is: the end he attacks, +1 or -1 along x, the colour of his shirt, what the sign says, and how fast the arrows run: 0 = they stand still, 1 = the ball is in front of the goal */
export interface Call { dir: number; colour: string; word: string; pace: number }

export class LastLight {
  private cv = document.createElement('canvas'); private sign: THREE.CanvasTexture; private now = ''; private pace = 0;
  u;
  constructor() {
    this.cv.width = 1024; this.cv.height = 128; this.sign = new THREE.CanvasTexture(this.cv); this.sign.anisotropy = 8;
    this.u = { uLast: { value: new THREE.Vector4(0, 0, 1, 0) }, uLastC: { value: new THREE.Color() }, uLastT: { value: this.sign } };
  }
  /** once a frame; null = there is no last attack, or it is over. Another call than the one that is on waits until that one is gone */
  step(dt: number, call: Call | null) {
    const L = this.u.uLast.value, key = call ? `${call.dir} ${call.colour} ${call.word}` : ''; if (call && L.y <= 0) { this.begin(call); this.now = key; } if (L.y <= 0) return;
    if (call) this.pace = L.x < 1 ? 0 : damp(this.pace, call.pace, 3, dt); L.x = clamp01(L.x + dt / ROUND); L.y = clamp01(L.y + (call && key === this.now ? dt : -dt) / GONE); L.w = (L.w + dt * Math.min(MOST, PACE * this.pace)) % 4;
  }
  /** at once, for another match */
  clear() { this.u.uLast.value.y = 0; }

  private begin({ dir, colour, word }: Call) {
    const c = this.u.uLastC.value.set(colour); c.multiplyScalar(Math.min(0.5, DARK / (c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722 + 1e-4))); this.u.uLast.value.set(0, 1, dir, 0); this.pace = 0; this.write(word);
  }
  /** the word between two bolts. Red = what shines, green = the dark plate behind it */
  private write(word: string) {
    const g = this.cv.getContext('2d')!, { width: W, height: H } = this.cv; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.font = "112px 'Anton'"; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = g.measureText(word).width, wide = Math.min(1.5, 640 / w), half = (w * wide) / 2; g.fillStyle = '#0f0'; g.fillRect(W / 2 - half - 110, 0, 2 * half + 220, H); g.fillStyle = '#ff0';
    g.save(); g.translate(W / 2, 72); g.scale(wide, 1); g.fillText(word, 0, 0); g.restore();
    for (const x of [W / 2 - half - 62, W / 2 + half + 62]) { g.beginPath(); for (const [a, b] of [[12, -50], [-26, 8], [-4, 8], [-12, 50], [26, -10], [4, -10]]) g.lineTo(x + a, H / 2 + b); g.fill(); }
    this.sign.needsUpdate = true;
  }
}
