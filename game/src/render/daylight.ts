import * as THREE from 'three';
import type { Quality } from './post.ts';

/*
 * What time it is over the stadium. Every time of day and every weather is one row of numbers: four far lights, the dome of the sky, what the
 * stands get of both, the lamps. Nothing is loaded and no shader changes when the clock does: the number of lights and of shadow maps stays, and
 * at night all that daylight adds is zero.
 */
export type TimeOfDay = 'day' | 'evening' | 'night';
/** 0 clear, 1 rain, 2 snow */
export type Weather = 0 | 1 | 2;
export const TIMES: readonly TimeOfDay[] = ['day', 'evening', 'night'];
/** ?time=day|evening|night, everything else is a night match */
export const askedTime = (query: string): TimeOfDay => TIMES.find((t) => t === new URLSearchParams(query).get('time')) ?? 'night';

type RGB = [number, number, number];
/** a far light: where it stands, strength, colour, how dark its shadows are (0 = none, then its map is not drawn either) and how soft */
type Far = [at: RGB, power: number, colour: string, shadow: number, blur: number];
export interface Look {
  /** the first one is the sun as long as it shines */ far: Far[];
  /** true: a disc in the sky, and the roof throws a shadow with an edge */ sun: boolean;
  /** light from the whole dome, light that comes back from the lawn, how much of both; reflections of the stadium */ dome: string; lawn: string; fill: number; env: number;
  /** what an open sky gives to a white wall in the stands */ amb: RGB;
  /** 1 = night: floodlight on the stands, brightness of the lamps themselves, their shafts of light, LED boards and screens */ flood: number; lamp: number; beam: number; led: number;
  /** 0..1: bands of the mower without the cones of the floodlights; how much blades glow that have the sun behind them */ bands: number; back: number;
  /** light on dust, turf in the air, rain and snow; colour of the distance and how thick the air is per metre */ air: RGB; haze: RGB; mist: number;
  /** the sky from top to bottom, how quickly it turns from one to the other, the glow around the sun */ zenith: RGB; horizon: RGB; rise: number; glow: RGB;
  /** sunny and shady side of a cloud; from which density on there is one, where it is full, how much it hides, how many stars there are */ cloud: RGB; shade: RGB; cover: [number, number, number, number];
  /** from which brightness on the picture blooms, and how much */ bloom: [number, number];
}

/** the hole in the roof: a rectangle with round corners, and the height of its rim */
export const ROOF = { X: 46, Z: 27, R: 22.6, Y: 34 };
/** The compact ground has four roofs and no ring. All measures from the same middles of its corners, ROOF.X and Z: how far out the front edge of a roof is and how high its top, how far out the houses in the corners begin and how high they are. So the sky is open over the corners. tools/grounds.ts holds them against the model */
export const EAVES = { R: 17, Y: 22.9, HOUSE: 22.6, TOP: 16.6 };
/** metres over which the edge of its shadow fades: half the width of the sun, seen from down there */
const EDGE = 0.45;

const FLOODS: [RGB, number, string][] = [[[-54, 42, -46], 1.75, '#eaf2ff'], [[54, 42, -46], 1.75, '#f2f5ff'], [[-46, 44, 50], 1.28, '#fff3e4'], [[46, 44, 50], 1.28, '#fff6ea']];
/** the four masts at k of their power, dark = the shadow of each */
const floods = (k: number, ...dark: number[]): Far[] => FLOODS.map(([at, power, colour], i) => [at, power * k, colour, dark[i] ?? 0, 2.2]);
const NIGHT: Look = {
  far: floods(1, 0.82, 0.82, 0.82, 0.82), sun: false, dome: '#b9cdf5', lawn: '#33502a', fill: 0.55, env: 0.75, amb: [0, 0, 0], flood: 1, lamp: 1, beam: 1, led: 1, bands: 0, back: 0, air: [1, 1, 1], haze: [0, 0, 0], mist: 0,
  zenith: [0.006, 0.011, 0.035], horizon: [0.075, 0.060, 0.095], rise: 0.42, glow: [0, 0, 0], cloud: [0.060, 0.052, 0.080], shade: [0.060, 0.052, 0.080], cover: [0.45, 0.85, 0, 1], bloom: [1, 0.85],
};
/** three in the afternoon. The sun stands behind the main stand and to the left: faces are lit, the far stand glows, and the roof lays its shadow along the near touchline */
const DAY: Look = {
  far: [[[-0.335, 0.743, 0.579], 4.1, '#fff6e4', 0.94, 1.5], ...floods(0.12).slice(1)], sun: true, dome: '#f0f1ee', lawn: '#7f9a4e', fill: 1.0, env: 0.6, amb: [0.42, 0.48, 0.58], flood: 0.1, lamp: 0.1, beam: 0, led: 0.62, bands: 1, back: 0.15, air: [1.28, 1.26, 1.2], haze: [0.60, 0.74, 0.92], mist: 0.0009,
  zenith: [0.105, 0.265, 0.64], horizon: [0.50, 0.68, 0.90], rise: 0.55, glow: [0.70, 0.62, 0.46], cloud: [1.22, 1.20, 1.16], shade: [0.60, 0.69, 0.83], cover: [0.50, 0.70, 1, 0], bloom: [1.9, 0.5],
};
/** three masts against a low sun: the one across from it leads and throws one clear shadow, so that nobody floats at the end the sun does not reach. The two behind the lens fill */
const LEAD = floods(0.7, 0, 0.85).slice(1).map(([at, power, ...rest], i): Far => [at, power * (i ? 0.8 : 1.6), ...rest]);
/** the last half hour of sun: it comes in low from the far left, one end of the pitch is gold, the other one already belongs to the lamps */
const EVENING: Look = {
  far: [[[-0.731, 0.454, -0.508], 6, '#ffc58c', 0.9, 2], ...LEAD], sun: true, dome: '#b4b9f2', lawn: '#5f5a34', fill: 1.1, env: 0.75, amb: [0.25, 0.20, 0.25], flood: 0.6, lamp: 0.7, beam: 0.45, led: 0.9, bands: 0.4, back: 0.95, air: [1.14, 0.94, 0.80], haze: [0.62, 0.36, 0.27], mist: 0.0016,
  zenith: [0.095, 0.115, 0.34], horizon: [0.98, 0.44, 0.27], rise: 0.95, glow: [1.30, 0.55, 0.20], cloud: [1.30, 0.54, 0.38], shade: [0.33, 0.19, 0.33], cover: [0.44, 0.76, 0.95, 0.12], bloom: [1.3, 0.75],
};
/** no sun: the whole sky is one soft lamp straight above, and the masts help it */
const DULL: Look = {
  ...DAY, far: [[[-0.15, 0.97, 0.2], 1.75, '#e9eef4', 0.5, 4.5], ...floods(0.24).slice(1)], sun: false, dome: '#dde3ea', lawn: '#4d5f3a', fill: 1.4, env: 0.95, amb: [0.44, 0.48, 0.54], flood: 0.35, lamp: 0.45, beam: 0.22, led: 0.78, bands: 0.45, back: 0, air: [1.05, 1.08, 1.12], haze: [0.50, 0.55, 0.60], mist: 0.0036,
  zenith: [0.42, 0.47, 0.54], horizon: [0.62, 0.67, 0.72], rise: 0.6, glow: [0, 0, 0], cloud: [0.74, 0.77, 0.81], shade: [0.40, 0.44, 0.50], cover: [0.05, 0.42, 1, 0], bloom: [1.5, 0.6],
};
/** dusk under clouds: the masts do the work, the sky is a last grey violet */
const DUSK: Look = {
  ...EVENING, far: floods(0.88, 0.7, 0.7, 0.7, 0.7), sun: false, dome: '#a8a6c8', lawn: '#3a4c30', fill: 0.75, amb: [0.12, 0.115, 0.16], flood: 0.88, lamp: 0.95, beam: 0.9, led: 0.95, bands: 0.2, back: 0, air: [1, 0.98, 1.04], haze: [0.20, 0.17, 0.23], mist: 0.0034,
  zenith: [0.12, 0.12, 0.20], horizon: [0.40, 0.27, 0.32], rise: 0.8, glow: [0, 0, 0], cloud: [0.31, 0.24, 0.31], shade: [0.13, 0.12, 0.19], cover: [0.05, 0.42, 1, 0], bloom: [1.1, 0.85],
};
/** snow sends most of the light back: `less` of it keeps the prints, the red lines and the orange ball readable */
const snowy = (l: Look, white: number, less: number): Look => ({ ...l, far: l.far.map(([at, power, ...rest]) => [at, power * less, ...rest]), fill: l.fill * less, env: l.env * less, lawn: '#aab6c6', amb: l.amb.map((v) => v * 1.12) as RGB, haze: l.haze.map((v) => v * white) as RGB, mist: l.mist * 1.35 });
/** by weather: clear, rain, snow */
export const LOOKS: Record<TimeOfDay, [Look, Look, Look]> = {
  day: [DAY, DULL, snowy(DULL, 1.22, 0.76)], evening: [EVENING, DUSK, snowy(DUSK, 1.2, 0.95)],
  // no stars above a rain cloud. Wet grass swallows light: the drops in the air hand some of that of the lamps back to it, from everywhere and a little bluer
  night: [NIGHT, { ...NIGHT, far: floods(1.03, 0.82, 0.82, 0.82, 0.82), dome: '#bccdf2', fill: 0.66, env: 0.88, cover: [0.30, 0.70, 0, 0] }, { ...NIGHT, cover: [0.30, 0.70, 0, 0] }],
};

const rgb = () => ({ value: new THREE.Color(0, 0, 0) }), one = (value = 1) => ({ value });
/** shared by everything that is drawn: set once, seen everywhere. As they stand here it is night */
export const airU = {
  /** towards the sun; then how dark the shadow of the roof is, how soft its edge, and which ground it is (grounds.ts; only Stadium.show() writes that). A plain array: three copies uniforms of its own materials, but never what is inside an array like this */
  uShade: { value: new Float32Array(6) },
  /** from which side (x, z) all far lights together fall on the nap of the mown grass: 0 = as much from one side as from the other */
  uNap: { value: new THREE.Vector2() },
  uSun: rgb(), uAmb: rgb(), uHaze: rgb(), uMist: one(0), uFlood: one(), uLamp: one(), uBeam: one(), uLed: one(), uAir: { value: new THREE.Color(1, 1, 1) },
};
/** The shadow of what is too fine for a shadow map, the netting of a goal (goal.ts), one row for each far light: how far it falls to x and to z for every metre of height, how many metres its edge blurs over that metre, and how much of all the light on the lawn it takes. The last one is 0 for a light whose shadows nobody draws, so frame and netting always throw theirs the same way */
export const castU = { uCast: { value: FLOODS.map(() => new THREE.Vector4(0, 0, 0, 0)) } };
export const skyU = { uZenith: rgb(), uHorizon: rgb(), uRise: one(0.42), uGlow: rgb(), uCloud: rgb(), uBase: rgb(), uCover: { value: new THREE.Vector4(0.45, 0.85, 0, 1) }, uDisc: one(0) };

const num = (v: number) => v.toFixed(2), MID = `vec2(${num(ROOF.X)}, ${num(ROOF.Z)})`;
/** 1 where the sun gets in through the hole in the roof, for any point below it: the same edge runs over grass, players, ball and stands. Nothing has to be drawn into a map for it.
 *  In the compact ground it comes in between the four roofs as well, over the houses in the corners. roofed() = metres behind the front edge of a roof, below 0 in the open; q from the middle of the corner */
export const SUNLIGHT = /* glsl */ `
uniform vec3 uShade[2];
float roofed(vec2 q){ return max(min(q.y - ${num(EAVES.R)}, (.41421 * q.y - q.x) * .92388), min(q.x - ${num(EAVES.R)}, (.41421 * q.x - q.y) * .92388)); }
float sunlight(vec3 p){
  if (uShade[1].z > .5) {
    vec2 s = uShade[0].xz / max(uShade[0].y, .05), a = abs(p.xz + s * max(${num(EAVES.Y)} - p.y, 0.)) - ${MID}, b = abs(p.xz + s * max(${num(EAVES.TOP)} - p.y, 0.)) - ${MID};
    return 1. - uShade[1].x * smoothstep(-1., 1., max(roofed(a), p.y < ${num(EAVES.TOP)} ? (b.x + b.y) * .70711 - ${num(EAVES.HOUSE)} : -9.) / max(uShade[1].y, .01));
  }
  vec2 q = abs(p.xz + uShade[0].xz * max(${ROOF.Y.toFixed(1)} - p.y, 0.) / max(uShade[0].y, .05)) - vec2(${ROOF.X.toFixed(1)}, ${ROOF.Z.toFixed(1)});
  return 1. - uShade[1].x * smoothstep(-1., 1., (length(max(q, 0.)) + min(max(q.x, q.y), 0.) - ${ROOF.R.toFixed(1)}) / max(uShade[1].y, .01));
}`;
/** light in the stands: how much of the sky a seat sees (and of the floodlights, they hang in the same hole), daylight on a wall that faces n, and the air in between. In the compact ground the steep rows lie deep under their roof, the houses in the corners in the open */
export const STANDS = /* glsl */ `${SUNLIGHT}
uniform vec3 uSun, uAmb, uHaze; uniform float uMist, uFlood;
float sees(vec3 p){ float d = max(abs(p.x) - 60., abs(p.z) - 41.);
  if (uShade[1].z > .5) { vec2 q = abs(p.xz) - ${MID}; float k = p.y < 5.5 ? mix(1., .70, smoothstep(2., 9., d)) : mix(.72, .42, smoothstep(6., 17., p.y)); return mix(max(k, .85), k, smoothstep(-2., 2., max(.41421 * q.y - q.x, .41421 * q.x - q.y))); }
  return p.y < 12. ? mix(1., .32, smoothstep(5.5, 18.5, d)) : mix(.78, .40, smoothstep(15., 29., p.y)); }
vec3 daylight(vec3 p, vec3 n){ return uAmb * sees(p) * (.66 + .34 * n.y) + uSun * max(dot(n, uShade[0]), 0.) * sunlight(p); }
float mist(vec3 p){ return 1. - exp(-uMist * distance(cameraPosition, p)); }`;

/** Everything that three.js lights itself (pitch, players, hair, ball, goals, flags) learns about the roof here and not material by material: light 0 is the sun, and it is cut off where the roof is in the way */
{
  const C = THREE.ShaderChunk as Record<string, string>, at = 'getDirectionalLightInfo( directionalLight, directLight );';      // tools/daylight.ts cries out if a new three.js words this differently
  C.lights_pars_begin += SUNLIGHT;
  C.lights_fragment_begin = C.lights_fragment_begin.replace(at, `${at}
		#if UNROLLED_LOOP_INDEX == 0
		directLight.color *= sunlight( ( vec4( geometryPosition, 0. ) * viewMatrix ).xyz + cameraPosition );
		#endif`);
  for (const k of ['standard', 'physical'] as const) (THREE.ShaderLib[k].uniforms as Record<string, THREE.IUniform>).uShade = airU.uShade;
}

/** the lights of the match and the clock that sets them */
export class Daylight {
  lights: THREE.DirectionalLight[] = []; look = NIGHT; private dome = new THREE.HemisphereLight(NIGHT.dome, NIGHT.lawn, NIGHT.fill); private now = ''; /** how much of the light on the lawn is gone in the shadow of each of them */ private dark: number[] = [];
  constructor(scene: THREE.Scene, q: Quality) {
    const maps = { low: 1, medium: 2, high: 4 }[q], size = q === 'high' ? 2048 : 1536;
    for (let i = 0; i < FLOODS.length; i++) {
      const l = new THREE.DirectionalLight(), s = l.shadow; l.userData.dir = new THREE.Vector3(0, 1, 0); l.castShadow = i < maps;
      s.mapSize.set(size, size); s.normalBias = 0.012; s.bias = -0.0003; Object.assign(s.camera, { left: -26, right: 26, top: 20, bottom: -20, near: 10, far: 130 }); scene.add(l, l.target); this.lights.push(l);
    }
    scene.add(this.dome); this.set('night', 0);
  }
  /** false when it already is that time in that weather */
  set(time: TimeOfDay, weather: Weather): boolean {
    const key = time + weather; if (key === this.now) return false; this.now = key; const L = (this.look = LOOKS[time][weather]), A = airU, S = skyU, nap = A.uNap.value.set(0, 0); let all = 0;
    L.far.forEach(([at, power, colour, dark, blur], i) => {
      const l = this.lights[i], s = l.shadow, d = (l.userData.dir as THREE.Vector3).fromArray(at).normalize(); l.color.set(colour); l.intensity = power; this.place(l); s.intensity = dark; s.radius = blur; nap.x += d.x * power; nap.y += d.z * power; all += power;
      s.autoUpdate = dark > 0; s.needsUpdate = true;      // a lamp without shadows keeps its map, or every shader would have to be built again, but nobody draws into it
    });
    nap.divideScalar(all);
    const steep = L.far.map(([at]) => at[1] / Math.hypot(...at)), lawn = L.far.reduce((s, [, power], i) => s + power * steep[i], 0.6 * L.fill + 0.5 * L.env);      // what falls on the grass: the lamps, the dome and the stands
    L.far.forEach(([at, power, , dark, blur], i) => { castU.uCast.value[i].set(-at[0] / at[1], -at[2] / at[1], (blur * 0.006) / steep[i], 0); this.dark[i] = (dark * power * steep[i]) / lawn; }); this.threads();
    this.dome.color.set(L.dome); this.dome.groundColor.set(L.lawn); this.dome.intensity = L.fill;
    const sun = this.lights[0]; (sun.userData.dir as THREE.Vector3).toArray(A.uShade.value); if (!L.sun) A.uShade.value.fill(0, 0, 3); A.uShade.value.set([L.sun ? 1 : 0, EDGE], 3); A.uSun.value.copy(sun.color).multiplyScalar(L.sun ? sun.intensity / Math.PI : 0);
    A.uAmb.value.fromArray(L.amb); A.uHaze.value.fromArray(L.haze); A.uMist.value = L.mist; A.uFlood.value = L.flood; A.uLamp.value = L.lamp; A.uBeam.value = L.beam; A.uLed.value = L.led; A.uAir.value.fromArray(L.air);
    S.uZenith.value.fromArray(L.zenith); S.uHorizon.value.fromArray(L.horizon); S.uRise.value = L.rise; S.uGlow.value.fromArray(L.glow); S.uCloud.value.fromArray(L.cloud); S.uBase.value.fromArray(L.shade); S.uCover.value.fromArray(L.cover); S.uDisc.value = L.sun ? 1 : 0; return true;
  }
  private place(l: THREE.DirectionalLight) { l.position.copy(l.target.position).addScaledVector(l.userData.dir, 70); }
  /** a slow machine gives up some of the shadow maps in the middle of a match (app.ts): then the netting gives up those shadows too */
  private threads() { this.lights.forEach((l, i) => { castU.uCast.value[i].w = l.castShadow ? this.dark[i] : 0; }); }
  /** keep the shadow maps tight around what is on screen */
  focus(c: THREE.Vector3, halfW: number, halfH: number) {
    this.threads();
    for (const l of this.lights) {
      if (!l.castShadow || !l.shadow.autoUpdate) continue;
      const s = l.shadow.camera, tx = (halfW * 2) / l.shadow.mapSize.x, q = (v: number) => Math.round(v / (tx * 8)) * tx * 8;
      if (Math.abs(s.right - halfW) > halfW * 0.04) { s.left = -halfW; s.right = halfW; s.top = halfH; s.bottom = -halfH; s.updateProjectionMatrix(); }
      l.target.position.set(q(c.x), 0, q(c.z)); this.place(l);
    }
  }
}

/** the dome: a gradient, the glow around the sun, clouds with a sunny and a shady side, stars, the sun itself */
export const SKY = {
  vertex: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragment: /* glsl */ `varying vec3 vD; uniform float uTime, uRise, uDisc; uniform vec3 uShade[2], uSun, uZenith, uHorizon, uGlow, uCloud, uBase; uniform vec4 uCover;
    float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    float puffs(vec2 q){ return n(q * 1.7 + uTime * .006) * .55 + n(q * 3.9 + 3. + uTime * .01) * .3 + n(q * 8.) * .15; }
    void main(){ vec3 d = normalize(vD); float y = max(d.y, 0.), m = max(dot(d, uShade[0]), 0.);
      vec3 c = mix(uHorizon, uZenith, pow(y, uRise)) + uGlow * (.34 * m * m * m + .8 * pow(m, 48.));
      vec2 q = d.xz / (y + .16); float cl = puffs(q), a = smoothstep(uCover.x, uCover.y, cl + ((n(q * 17.) - .5) * .10 + (n(q * 37.) - .5) * .05) * uCover.z) * smoothstep(.02, .3, y) * (1. - .92 * smoothstep(.955, .99, m));      // as long as it shines no cloud stands before the sun
      vec3 body = mix(uBase, uCloud, clamp(.72 + 3. * (cl - puffs(q + uShade[0].xz * .4)) - 1.6 * (cl - .5), 0., 1.)) + uGlow * .30 * m * m;      // thinner towards the sun: that side is lit. Dark where it is thick
      c = c * (1. - uCover.z * a) + body * a;
      vec2 sp = d.xz / (y + .3) * 90.; float st = step(.9965, h(floor(sp))) * smoothstep(.45, .1, length(fract(sp) - .5)); c += vec3(.8, .88, 1.) * st * smoothstep(.62, .35, cl) * .7 * uCover.w;
      c += uDisc * uSun * (14. * smoothstep(.99990, .99996, m) + .6 * pow(m, 900.)) * (1. - .85 * a);
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};
