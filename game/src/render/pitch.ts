import * as THREE from 'three';
import { loadTexture } from '../core/assets.ts';
import { Rng } from '../core/math.ts';
import { F } from '../game/field.ts';
import { airU } from './daylight.ts';
import type { Ground } from './grounds.ts';
import { MAP, Marks } from './marks.ts';
import type { Quality } from './post.ts';

/** as many boots as real blades make room for: those nearest to the focus */
const BOOTS = 6;
/** Clubs that have their ground mown as deep across as along, so that it lies in squares. All others play at home on stripes. By name, the one thing of a club that never changes (kit.ts) */
const SQUARES: ReadonlySet<string> = new Set(['ŞİMŞEK', 'ARNO', 'FALKEN', 'MOLEN']);
/** the rows of lamps in either ground, uRail and uRung: SD.lamps of the bowl, `lamps` in compact-data.json */
const RAILS: Record<Ground, [[number, number, number, number], [number, number]]> = { 0: [[68.6, 49.6, 34, 12.7], [1.6, 4.8]], 1: [[63.5, 44.5, 19.7, 8], [0, 0]] };

/** Turf: mown bands and real blades that share one colour, analytic chalk that is always sharp, water, snow, and everything the match has pressed or torn into it. */
export class Pitch {
  mesh!: THREE.Mesh;
  blades!: THREE.Mesh;
  marks!: Marks;
  private sky = -1; private crew: ArrayLike<number> | null = null; private away = new Float32Array(BOOTS);
  u = {
    uAlb: { value: null as THREE.Texture | null }, uNrm: { value: null as THREE.Texture | null }, uMark: { value: null as THREE.Texture | null }, uNoise: { value: null as THREE.Texture | null },
    uWet: { value: 0.35 }, uSnow: { value: 0 }, /** 0..1 how long it has been raining or snowing on this match */ uSoak: { value: 0 }, uTime: { value: 0 }, uFocus: { value: new THREE.Vector3() }, uBladeAmt: { value: 0 }, uBall: { value: new THREE.Vector3(0, -9, 0) },
    /** 0 at night. Daylight: no cones of the floodlights and deeper bands; how far the lamps are dimmed; how much the grass glows with the sun behind it */ uDay: { value: 0 }, uDim: { value: 0 }, uBack: { value: 0 }, uShade: airU.uShade, uNap: airU.uNap,
    /** how it is mown: 0 = in stripes, 1 = in squares, host() */ uCheck: { value: 0 },
    /** the lamps that wet grass mirrors, show(): how far out they hang, x and z, how high, metres from one to the next; and where the first one is, far or right, near or left */ uRail: { value: new THREE.Vector4(...RAILS[0][0]) }, uRung: { value: new THREE.Vector2(...RAILS[0][1]) },
    /** radius of the ball as it is drawn */ uBallR: { value: F.BALL }, /** x, z of a boot, then the way it points, as long as its contact shadow is strong */ uBoot: { value: new Float32Array(BOOTS * 4) },
  };

  async init(scene: THREE.Scene, q: Quality = 'high') {
    const sharp = q === 'low' ? 4 : q === 'medium' ? 8 : 16, [a, n] = await Promise.all([loadTexture('grass_albedo.webp', true, true, sharp), loadTexture('grass_normal.webp', false, true, sharp >> 1)]);
    this.marks = new Marks(q); this.marks.fresh(); this.u.uAlb.value = a; this.u.uNrm.value = n; this.u.uNoise.value = noiseTile(); this.u.uMark.value = this.marks.rt.texture;

    const geo = new THREE.PlaneGeometry(132, 96, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 });
    if (q !== 'medium') m.defines = { ...m.defines, [q === 'low' ? 'PLAIN' : 'COMBED']: '' };
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${TURF}`)
        .replace('#include <map_fragment>', GROUND)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pRough;')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(pN, 0.)).xyz);')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          float open = 0.; for (int i = 0; i < NUM_DIR_LIGHTS; i++) open += directionalLights[i].color.g * max(dot(normal, directionalLights[i].direction), 0.) * (i == 0 ? sunlight(vW) : 1.);      // what would fall here if nobody stood in the way
          reflectedLight.directDiffuse *= mix(1., min(reflectedLight.directDiffuse.g * PI / max(diffuseColor.g * open, 1e-3), 1.), pDeep);      // the masts wash each other's shadows out: from afar those need more weight, most where they meet under the boots${through('(1. + .35 * pLean) * pTip')}
          float lit = clamp(reflectedLight.directDiffuse.g / max(diffuseColor.g, 1e-3), 0., 1.);      // the mirrored lamps stay out of a player's shadow
          reflectedLight.directSpecular = reflectedLight.directSpecular * pSpec + pGlow * lit * lit; reflectedLight.indirectSpecular *= pSpec;`);
    };
    this.mesh = new THREE.Mesh(geo, m);
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);
    this.buildBlades(scene, q === 'high' ? 64000 : 36000);
  }

  /** tufts of real blades that wrap around the point a low camera looks at: thick there, thinner with every ring */
  private buildBlades(scene: THREE.Scene, N: number) {
    const g = new THREE.InstancedBufferGeometry(), v: number[] = [], ix: number[] = [];
    for (let b = 0; b < 3; b++) { const k = v.length / 3; v.push(-1, 0, b, 1, 0, b, -1, 0.5, b, 1, 0.5, b, 0, 1, b); ix.push(k, k + 1, k + 3, k, k + 3, k + 2, k + 2, k + 3, k + 4); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(ix);
    const o = new Float32Array(N * 4), c = new Float32Array(N), R = new Rng(1888);
    for (let i = 0; i < N; i++) { o[i * 4] = R.next(); o[i * 4 + 1] = R.next(); o[i * 4 + 2] = R.next() * 6.283; o[i * 4 + 3] = R.next(); c[i] = i < N * 0.45 ? 5 : i < N * 0.78 ? 11 : 24; }
    g.setAttribute('ofs', new THREE.InstancedBufferAttribute(o, 4)); g.setAttribute('cell', new THREE.InstancedBufferAttribute(c, 1));
    g.instanceCount = N;
    const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 ofs; attribute float cell; uniform vec4 uBoot[${BOOTS}]; uniform vec3 uFocus; uniform float uTime, uBladeAmt, uSnow; uniform sampler2D uMark; varying vec3 vW; varying float vT, vR, vS, vK, vP, vC;
        ${UNDER}
        ${LAWN}`)
        // every blade has two dice: vR = how long it is, vS = how old, that is how wide, how far bent and how bright. Three of them make a tuft, but never a regular star
        .replace('#include <beginnormal_vertex>', `
        float t = position.y, sag = fract(ofs.w * 5.7 + position.z * .61), an = ofs.z + position.z * 2.1 + (sag - .5) * 1.5; vec2 dir = vec2(cos(an), sin(an));
        vec3 objectNormal = normalize(vec3(-dir.x, 1.9 + 1.5 * t, -dir.y));      // its face looks up and away from where it leans: steep at the root, nearly flat at the bent tip`)
        .replace('#include <begin_vertex>', `
        vT = t; vR = fract(ofs.w + position.z * .37); vS = sag;
        vec2 p = mod(ofs.xy * cell - uFocus.xz + cell * .5, cell) - cell * .5 + uFocus.xz; float dist = length(p - uFocus.xz) / (cell * .5); p += dir * .011;
        vec4 mk = textureLod(uMark, p / vec2(${MAP.W.toFixed(1)}, ${MAP.H}) + .5, 0.); vec2 fb = p - uBall.xz; float near = smoothstep(.21, .07, length(fb)) * step(uBall.y, .3), shut = 0.;
        for (int i = 0; i < ${BOOTS}; i++) { vec2 q = p - uBoot[i].xy, to = uBoot[i].zw; float k = length(to), al = dot(q, to) / max(k, .01), e = max(1. - 23. * dot(q, q) + 14. * al * al, 0.); shut = max(shut, k * e * e); }      // the contact shadow of a boot lies on the ground, blades would stick out of it with bright tips
        float flat_ = max(max(mk.a, near), shut * .8); vP = mk.a; vC = max(shut, under(p));
        float cd = distance(cameraPosition, vec3(p.x, 0., p.y)); vK = max(smoothstep(2.5, 11., cd), cell > 6. ? .8 : smoothstep(.5, 1., dist));      // where blades are thin or few they take the colour of the ground and shrink into it: dark roots only show in thick grass
        // measured on the modelled tile of art/build_grass.py (its shortest tenth, middle, tallest tenth): tips 13, 22, 30 mm high and 9, 16, 22 mm away from the root, 3 to 5 mm wide
        float hgt = (.0195 + .0270 * vR) * uBladeAmt * smoothstep(1., .72, dist) * smoothstep(17., 10., cd) * step(abs(p.x), 55.4) * step(abs(p.y), 35.9) * (1. - .72 * flat_) * (1. - smoothstep(.22, .55, mk.r)) * (1. - .35 * used(p)) * mix(1., .66 * step(.70, vR), uSnow);
        vec2 s = bands(p), e = floor(s + .5), way = (1. - 2. * mod(e, 2.)) * (2. * smoothstep(-.03, .03, s - e) - 1.), lay = mix(vec2(.42, .09), vec2(.33, .28), uCheck);      // which way the mower laid them, turning over where the colour of the band does, and how far along and across: in squares both ways, together no further than in stripes
        vec2 ln = dir * (.26 + .44 * sag) + vec2(way.y * lay.y, -way.x * lay.x) + .09 * vec2(sin(p.y * 8.3 + p.x * 3.1), cos(p.x * 7.1 - p.y * 4.7)) + .05 * vec2(sin(uTime * 1.7 + p.x), cos(uTime * 1.3 + p.y));      // each its own way, all of them with the band, neighbours a little alike, and hardly any wind
        ln = mix(ln, dir * 1.6, mk.a) + fb / max(length(fb), .01) * near * 2.2;      // a boot leaves them lying any way, the ball pushes them aside
        float w = (.00155 + .0011 * sag) * (1. - t * t) * (1. + cd * .11);
        vec3 transformed = vec3(p.x, 0., p.y) + vec3(-dir.y, 0., dir.x) * position.x * w + vec3(ln.x * t * t * hgt, t * hgt * (1. - (.20 + .28 * sag) * t), ln.y * t * t * hgt);      // an old blade hangs over, a young one stands
        vW = transformed;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${TURF}\nvarying float vT, vR, vS, vK, vP, vC;`)
        .replace('#include <map_fragment>', `
          float lean; vec4 wide = broad(vW.xz), tuft = fine(vW.xz); vec3 c = turf(vW.xz, wide, tuft, normalize(cameraPosition - vW), .003, lean) * mix(mix(.42, 1.28, vT) * (.76 + .48 * vS), .97 + .10 * vT, vK);
          c *= mix(mix(vec3(.88, 1., 1.07), vec3(1.13, 1., .91), vR), vec3(1.), vK);      // no two blades are the same green: what has shot up is younger and yellower
          c = mix(c, vec3(.225, .200, .082), step(.965, vS) * smoothstep(.1, .8, vT) * .6 * (1. - vK));      // one in thirty is old and dies from the tip
          c *= mix(vec3(1.), SOAKED, rain()) * (1. - .34 * vP * (1. - uSnow)); c = mix(c, vec3(.42, .47, .52), uSnow * vT * .35);
          c = mix(c, lime(), chalk(lines(vW.xz + (vR - .5) * .03 * (1. - vK)), vec2(.004)) * worn(wide, tuft, vP, used(vW.xz)) * mix(smoothstep(.05, .4, vT), 1., vK) * .92);      // a leaf beside the line may have caught some, one on it may not
          diffuseColor.rgb = c * (1. - vC * mix(.31 + .31 * vT, .30, vK));`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.72, mix(.40, .60, vK), rain());')
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(mix(vNormal, (viewMatrix * vec4(0., 1., 0., 0.)).xyz, vK * .9)); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${through('mix(.35 + 1.3 * vT, 1., vK) * (1. + .35 * lean)')}
          float stand = (1. - vK) * (1. - .8 * uSnow);      // 1 = thick grass that can be seen blade by blade
          reflectedLight.directDiffuse *= 1. + stand * (1. - uDay) * .30 * vT * vT * vec3(1., 1.1, .7);      // there is always a mast behind a blade: its tip lets some of that light through
          reflectedLight.indirectDiffuse *= mix(1., .55 + .55 * vT, stand);      // and hardly any sky gets down to its root
          float gl = mix(mix(.22, .40 + .90 * vR, rain()) * vT, mix(.10, .46 - .24 * masts(), rain()), vK); reflectedLight.directSpecular *= gl; reflectedLight.indirectSpecular *= gl * mix(.5, 1., vK);`);
    };
    this.blades = new THREE.Mesh(g, m);
    this.blades.frustumCulled = false; this.blades.receiveShadow = true; this.blades.visible = false;
    scene.add(this.blades);
  }

  /** whose ground it is today. Only a number for the programs that are already there: nothing is built or loaded for it */
  host(club: string) { this.u.uCheck.value = SQUARES.has(club) ? 1 : 0; }
  /** the ground around it: other lamps hang over it. Only numbers here too */
  show(ground: Ground) { this.u.uRail.value.set(...RAILS[ground][0]); this.u.uRung.value.set(...RAILS[ground][1]); }

  /** permanent mark left by slides, dives and hard stops */
  scar(x0: number, z0: number, x1: number, z1: number, w = 0.3, a = 0.5) { this.marks.slide(x0, z0, x1, z1, w, a); }

  /** once per frame, before the picture: what boots and ball do to the turf. `feet` are the contact shadows of the actors, new ones mean a new match */
  update(r: THREE.WebGLRenderer, dt: number, feet: THREE.InstancedMesh | null, ball: THREE.Mesh) {
    const m = feet?.instanceMatrix.array ?? null, snow = this.u.uSnow.value > 0.5, sky = snow ? 2 : this.u.uWet.value > 0.7 ? 1 : 0;
    if (sky !== this.sky || m !== this.crew) { this.sky = sky; this.crew = m; this.marks.fresh(); this.u.uSoak.value = 0; } this.u.uSoak.value = Math.min(1, this.u.uSoak.value + dt / 240);
    if (dt > 0) { if (feet) this.marks.walk(feet.instanceMatrix.array, feet.geometry.attributes.k.array, dt); this.marks.roll(ball.position, ball.scale.x); }
    this.marks.update(r, dt, [26, 40, 260][sky]); this.u.uBallR.value = ball.scale.x; this.u.uBoot.value.fill(0); if (feet) this.tread(feet.instanceMatrix.array, feet.geometry.attributes.k.array);
  }

  /** which boots stand among the real blades: the nearest ones to the focus, as the contact shadows know them (three spots per body: hips, left, right) */
  private tread(m: ArrayLike<number>, k: ArrayLike<number>) {
    const B = this.u.uBoot.value, D = this.away, f = this.u.uFocus.value; D.fill(Infinity);
    for (let s = 0; s + 2 < k.length; s += 3) for (let i = s + 1; i < s + 3; i++) {
      if (k[i] < 0.05) continue; const o = i * 16, d = (m[o + 12] - f.x) ** 2 + (m[o + 14] - f.z) ** 2; let far = 0; for (let j = 1; j < BOOTS; j++) if (D[j] > D[far]) far = j;
      if (d >= D[far]) continue; const q = k[i] / (Math.hypot(m[o + 8], m[o + 10]) || 1), b = far * 4; D[far] = d; B[b] = m[o + 12]; B[b + 1] = m[o + 14]; B[b + 2] = m[o + 8] * q; B[b + 3] = m[o + 10] * q;
    }
  }
}

/** four noises in one small tile that repeats: r and a = broad patches, g = clumps, b = nap. Cheaper than computing them per pixel, and mipmaps calm them in the distance. Its own dice: the same lawn at every start, whatever else the scene is built of */
function noiseTile(n = 256) {
  const px = new Uint8Array(n * n * 4), R = new Rng(1863), dice = () => R.next(), S = (t: number) => t * t * (3 - 2 * t);
  [[4, 8, 16, 32], [12, 24, 48], [64, 128], [4, 8, 16, 32]].forEach((octaves, ch) => {
    const v = new Float32Array(n * n); octaves.forEach((c, o) => { const L = Float32Array.from({ length: c * c }, dice), k = 0.55 ** o; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = (x * c) / n, Y = (y * c) / n, i = Math.floor(X), j = Math.floor(Y), fx = S(X - i), fy = S(Y - j), a = j * c, b = ((j + 1) % c) * c, i1 = (i + 1) % c; v[y * n + x] += k * ((L[a + i] * (1 - fx) + L[a + i1] * fx) * (1 - fy) + (L[b + i] * (1 - fx) + L[b + i1] * fx) * fy); } });
    let m = 0, s = 0; for (const x of v) m += x / v.length; for (const x of v) s += (x - m) ** 2 / v.length; s = Math.sqrt(s) * 4.4; v.forEach((x, i) => { px[i * 4 + ch] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + (x - m) / s))); });
  });
  const t = new THREE.DataTexture(px, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/** a blade is thin: whoever looks towards a low sun sees its light come through, greener and yellower than it went in. Not where the roof is in the way, nor behind a player. `much` = how much of it this spot lets through, 1 = the mean */
const through = (much: string) => /* glsl */ `
          if (uBack > 0.) reflectedLight.directDiffuse *= 1. + uBack * (1. - .8 * uSnow) * pow(max(.5 + .5 * dot(normalize(vW - cameraPosition), uShade[0]), 0.), 3.) * sunlight(vW) * (${much}) * vec3(1.06, 1.1, .8);`;
const f1 = (x: number) => x.toFixed(2);
/** how much of the sky the drawn ball takes from a point of the turf: a sphere above a plane. It touches: 1 below it, and a soft rim that fades as it rises */
const UNDER = /* glsl */ `uniform vec3 uBall; uniform float uBallR;
float under(vec2 p){ float h = max(uBall.y, 0.); vec2 q = p - uBall.xz; float d = max(dot(q, q) + h * h, 1e-4); return min(uBallR * uBallR * h / (d * sqrt(d)), 1.); }`;
/** what the groundsman and a season of matches have made of the lawn: blades lie and grow by it, and both surfaces are coloured by it */
const LAWN = /* glsl */ `
uniform float uCheck;      // 0 = stripes, 1 = squares
/** where p lies among the bands of the mower, one unit each. A man steers it: every edge wanders by some centimetres, each in its own way */
vec2 bands(vec2 p){ vec2 s = p / vec2(5.5555, 5.3333) + .5, k = floor(s + .5); return s + .010 * sin(p.yx * .17 + k * 2.4) + .003 * sin(p.yx * .53 + k * 4.1); }
/** 0..1 how much is played on a place: the goal mouth and the keeper's own ground in it, the penalty spot with the steps before it, the centre, then a wide lane from box to box */
float used(vec2 p){
  vec2 q = abs(p), g = vec2(${f1(F.HX)} - q.x, q.y), m = (g - vec2(4., 0.)) / vec2(7.5, 9.), k = (g - vec2(1.4, 0.)) / vec2(2.6, 4.6), s = (g - vec2(${f1(F.SPOT + 0.6)}, 0.)) / vec2(2.4, 1.5);
  vec4 d = max(1. - vec4(dot(m, m), dot(k, k), dot(s, s), dot(q, q) / 70.), 0.);
  return min(dot(d * d, vec4(.66, .36, .40, .50)) + .14 * (1. - smoothstep(8., 26., q.y)), 1.);
}`;
/** shared by the ground and its blades, so that nobody sees where one ends and the other begins */
const TURF = /* glsl */ `
varying vec3 vW;
uniform sampler2D uAlb, uNrm, uMark, uNoise; uniform float uWet, uSnow, uSoak, uBladeAmt, uDay, uDim, uBack; uniform vec3 uFocus; uniform vec2 uNap, uRung; uniform vec4 uRail;
const vec3 SOAKED = vec3(.65, .73, .745);      // what rain leaves of the colour of dry grass: deeper, but never turquoise
float sunlight(vec3 p);      // of daylight.ts, it follows with the lights
${UNDER}
${LAWN}
float rain(){ return smoothstep(.4, 1., uWet); }      // .35 is the dew of a dry evening
float masts(){ return 1. - smoothstep(0., .2, uDay); }      // 1 in a night match, 0 as soon as the sky gives light too. Then all that wet grass can mirror are the lamps, and lamps() draws those: their wide sheen on top of it would be the same light twice, a grey veil over the green
vec4 broad(vec2 p){ return texture2D(uNoise, p / 41.); }
vec4 fine(vec2 p){ return texture2D(uNoise, mat2(.8, .6, -.6, .8) * p / 6.7); }
vec4 marks(vec2 p){ return texture2D(uMark, p / vec2(${MAP.W.toFixed(1)}, ${MAP.H}) + .5) * step(abs(p.x), 54.9) * step(abs(p.y), 35.1); }
/** +1 and -1 in turn, one unit each and none as strong as the other, softened over w at the edge */
float band(float s, float w){ float k = floor(s + .5); vec2 i = vec2(k - 1., k); i = (1. - 2. * mod(i, 2.)) * (.82 + .36 * fract(sin(i * 12.9898) * 43758.5453)); return mix(i.x, i.y, smoothstep(-w, w, s - k)); }
/** what boots have left of a chalk line: thinner here and there, more so where much is played, most where it has just been stepped on. The red lines in the snow are fresh */
float worn(vec4 a, vec4 b, float down, float play){ return 1. - (1. - uSnow) * ((.13 + .20 * play) * smoothstep(.45, .80, .5 * (a.g + b.g)) + .16 * down); }
/** what the lines are drawn with: chalk that does not blind in the sun, red on snow */
vec3 lime(){ return mix(vec3(.770, .785, .745) * (1. - .20 * rain()) * (1. - .14 * uDay * (1. - rain())), vec3(.70, .03, .03), uSnow); }
/** healthy grass at p, px = metres per pixel. lean: +1 = the blades of this band turn their bright backs to the eye, -1 = one looks into them */
vec3 turf(vec2 p, vec4 a, vec4 b, vec3 V, float px, out float lean){
  vec4 w = texture2D(uNoise, p.yx / 167. + .37);      // as wide as a penalty area: no two ends of a pitch are the same
  float play = used(p), lush = .6 * w.g + .4 * a.g, earth = smoothstep(.50, .84, .5 + .5 * (a.a - a.g)); vec2 s = bands(p) + (b.r - .5) * vec2(.018, .040);
  // how much is seen of the cut along z and of the one across it. In stripes the last one went along z and only a trace of the other is left. In squares both are nearly as strong and share what the stripes have for themselves: light on light is the brightest, dark on dark the deepest, the rest lies between. There neither ever turns over, so that squares stay squares from every side
  vec2 cut = mix(vec2(.32 + .55 * V.z + .21 * uNap.y, .10 - .07 * V.x - .12 * uNap.x), vec2(.39 + .18 * V.z + .10 * uNap.y, .49 - .12 * V.x - .12 * uNap.x), uCheck);
  lean = band(s.x, (px * .7 + .15) / 5.5555) * cut.x + band(s.y, (px * .7 + mix(.34, .26, uCheck)) / 5.3333) * cut.y;      // a band is bright when the eye or the light is behind its blades, and it turns over within a hand or two
  lean = (lean + .04 * cos(18.8496 * s.x)) * (.62 + .80 * lush) * (1. - .40 * play);      // three times along each band. Thick grass lies down well, where boots have been all season it stands any way
  lean = mix(lean, -.12, smoothstep(-px, px + .03, max(abs(p.x) - ${f1(F.HX)}, abs(p.y) - ${f1(F.HZ)})));      // the strip behind the lines is mown along them
  float t = lean * (1. + .25 * uDay); vec3 c = mix(vec3(.064, .173, .058), vec3(.097, .254, .077), .5 + .62 * t / (1. + .38 * abs(t)));      // emerald: little red, some blue. Bends, but never hits a limit: also the strongest band keeps its patches at noon
  c *= (1. + .16 * a.r) * (.94 + .12 * b.g) * (.94 + .12 * w.a);
  c *= mix(vec3(.95, 1., 1.06), vec3(1.06, 1., .95), a.a) * mix(vec3(.945, 1.01, 1.05), vec3(1.045, .99, .955), clamp(.5 + .7 * (w.r - .5) + .35 * (a.g - .5), 0., 1.));      // richer and poorer ground, cooler and warmer patches, small ones in wide ones: they never follow the bands
  c *= mix(vec3(1.10, 1.02, .93), vec3(.90, .98, 1.06), lush) * mix(vec3(1.), vec3(1.10, .955, .86), earth);      // thick grass is deep green, short grass yellower, and where it is thin some of the earth below shows through: a warmer tone, not a lighter one
  c *= mix(vec3(1.), vec3(1.21, .985, .95), play * (.40 + 1.2 * smoothstep(.25, .80, .5 * (a.g + b.g))));      // where most is played it is thin and dry, in patches: paler, never yellow
  c *= mix(vec3(1.), mix(vec3(1., .91, .99), vec3(.87, .855, 1.), sunlight(vec3(p.x, 0., p.y))), uDay * (1. - rain()));      // in daylight blades shade each other: less red and green, so that the sun does not make it glow like paint. In the shadow of the roof there is less to tame, and without its red it would turn to poison; under a rain cloud there is no sun at all
  c *= mix(mix(vec3(.975, 1., 1.04), vec3(1.03, 1., .965), clamp(.5 + p.y / ${f1(F.HZ * 2)}, 0., 1.)), vec3(1.), uDay);      // the masts across are colder than those on this side
  return c * (1.05 - .16 * (1. - uDay) * smoothstep(.35, 1.1, length(p / vec2(56., 38.))));      // the floodlights meet in the middle
}
float line(float d, float w){ float h = max(.06, w * .60); return (1. - smoothstep(h - w * .5 - .004, h + w * .5 + .004, d)) * min(1., .34 + .13 / w); }      // never thinner than a pixel, so it cannot flicker
/** how far it is to the middle of the next line along z, of the next one along x, of the next arc or spot */
vec3 lines(vec2 p){
  const float X = ${f1(F.HX)}, Z = ${f1(F.HZ)}; vec2 q = abs(p), g = vec2(X - q.x, q.y);
  float ax = min(max(min(abs(g.x), q.x), q.y - Z), min(max(abs(g.x - ${f1(F.BOXX)}), q.y - ${f1(F.BOXZ)}), max(abs(g.x - ${f1(F.SIXX)}), q.y - ${f1(F.SIXZ)})));      // goal lines and halfway, box, six yards
  float az = min(max(abs(q.y - Z), -g.x), min(max(abs(q.y - ${f1(F.BOXZ)}), max(g.x - ${f1(F.BOXX)}, -g.x)), max(abs(q.y - ${f1(F.SIXZ)}), max(g.x - ${f1(F.SIXX)}, -g.x))));
  float sp = length(g - vec2(${f1(F.SPOT)}, 0.)), ar = min(abs(length(p) - ${f1(F.CIRC)}), max(abs(sp - ${f1(F.CIRC)}), ${f1(F.BOXX)} - g.x));
  ar = min(ar, max(abs(length(q - vec2(X, Z)) - 1.), max(q.x - X, q.y - Z))); ar = min(ar, min(length(p), sp) - .10);
  return vec3(ax, az, ar);
}
/** chalk at these distances, w = metres per pixel along x and z */
float chalk(vec3 d, vec2 w){ return max(line(d.z, (w.x + w.y) * .5), max(line(d.x, w.x), line(d.y, w.y))); }
/** the lamps under the roof the way wet grass shows them: a column of fine streaks below every one, strongest where the look is mirrored up to them. n = noise that frays the edges */
float lamps(vec2 p, float n){
  vec2 v = p - cameraPosition.xz, s = vec2(v.x < 0. ? -1. : 1., v.y < 0. ? -1. : 1.); float l = max(length(v), .1);
  vec2 d = v / l, t = (s * uRail.xy - p) / (s * max(abs(d), 1e-3)); float D = max(min(t.x, t.y), 1.);      // how far the roof is that way
  float u = t.y < t.x ? p.x + d.x * D + (s.y < 0. ? uRung.x : uRung.y) : p.y + d.y * D - (s.x > 0. ? uRung.x : uRung.y), e = (atan(uRail.z / D) - atan(cameraPosition.y / l)) / .42;
  float z = textureLod(uNoise, vec2(atan(d.y, d.x) * 1.90986, l * .004), 0.).b;      // light runs towards the eye in thin lines
  return exp(-e * e) * (.14 + .86 * pow(.5 + .5 * cos(6.28318 * (u / uRail.w + (n - .5) * .10)), 3.)) * (.30 + 2.8 * z * z);
}`;
const GROUND = /* glsl */ `
vec3 pN = vec3(0., 1., 0.), pGlow = vec3(0.); float pRough, pSpec, pLean, pTip, pDeep;      // pTip: how much of the sun behind it a tuft lets through, 1 = the mean. pDeep: how much weight shadows gain
{
  vec2 p = vW.xz, gx = dFdx(p), gy = dFdy(p), fw = abs(gx) + abs(gy); float px = min(length(gx), length(gy)), near = 1. - smoothstep(.004, .024, px), afar = smoothstep(4., 12., length(vViewPosition)), leaf = near * (1. - .75 * afar), wet = rain();      // near: how much a pixel can show. leaf: how much of it single blades get, a sharp screen must not make sand of them from afar
  vec3 V = normalize(cameraPosition - vW); vec4 a = broad(p), b = fine(p), d = texture2D(uNoise, p / vec2(1.7, 4.3)), m = marks(p);
  vec3 c = turf(p, a, b, V, px, pLean);
  // up close every blade of the tile, two turns of it so that it never repeats; from afar only the nap the mower has combed
  vec3 g = mix(texture2D(uAlb, p / .92).rgb, texture2D(uAlb, mat2(.6, -.8, .8, .6) * p / .97 + .37).rgb, smoothstep(.44, .56, b.a)) / textureLod(uAlb, vec2(.5), 12.).rgb;
  float l = dot(g, vec3(.3, .6, .1)); c *= mix(vec3(1.), mix(vec3(l), g, .6), mix(.22, .92, leaf)) * (1. + (d.b - .5) * mix(.18, .10, leaf));
  // a match camera is too far away for blades, but not for the tufts they stand in. Half of them are combed along the bands, half are clumps of another size and turn, so that neither tile can be seen to repeat. A breath of it is enough: more looks like wool, less like paint (tools/floods.ts)
  // The evening sun comes through the tufts and from their side at once, which adds up: there both are a third weaker, on the whole pitch alike, so that nothing changes at the edge of a shadow. By day (uBack .15) and under the lamps (0) all of it stays
  float still = 1. - .31 * smoothstep(.15, .95, uBack), tuft = mix(.5, mix(d.g, b.b, .5), still), flank = 0.;
  c *= mix(vec3(1.), mix(vec3(.87, .88, .915), vec3(1.125, 1.12, 1.07), tuft), afar); pTip = mix(1., .88 + .24 * tuft, afar); pDeep = .6 * afar * (1. - uDay) * (1. - uSnow);
  #ifdef COMBED
  flank = (texture2D(uNoise, (p - vec2(.045, 0.)) / vec2(1.7, 4.3)).g - d.g) * .22 * still * afar;      // and a low sun on one side of them, the left one: it never comes from the right
  #endif
  c *= 1. - .30 * uBladeAmt * smoothstep(2.4, 1.2, distance(p, uFocus.xz)) * smoothstep(11., 3., length(vViewPosition));      // it is dark between real blades
  #ifndef PLAIN
  { vec3 n = (texture2D(uNrm, p / .92).rgb * 2. - 1.) * .34 * near * (1. - afar); pN = normalize(vec3(n.x + flank, 1., -n.y)); }      // single leaves up close, whole tufts from afar
  #endif
  // what the match has done to it: bruised first, then torn down to the soil
  float tear = m.r * (.70 + .60 * b.b), soil = smoothstep(.24, .60, tear + (d.b - .5) * .22 + (.8 - l) * .30 * near) * (1. - .6 * uSnow), down = m.a;      // single blades still stand over the earth
  c = mix(c, vec3(.130, .147, .056) * (.6 + .4 * l), smoothstep(.02, .30, tear) * .55); c = mix(c, mix(vec3(.078, .056, .034), vec3(.036, .026, .017), wet) * (.65 + .7 * d.g), soil * .88);
  c *= 1. + down * mix(mix(.07, -.20, near), -.24, wet);      // up close a print is a hollow, from afar flat blades shine; in the rain it fills with water
  // rain: deep colour everywhere, water only where the ground is low or trodden, and in it the lamps of the roof
  float film = wet * smoothstep(.62 - .14 * uSoak, .84 - .12 * uSoak, a.a * .62 + b.r * .38 + down * .16 + soil * .2), calm = smoothstep(.1, 1.3, distance(p, uBall.xz)); c *= mix(vec3(1.), SOAKED * (1. - .20 * film), wet);
  film *= calm;      // the water stays where it is, but nothing shines right around the ball
  if (wet > .01) pGlow = mix(vec3(1., .90, .72), vec3(.72, .92, .97), .5 + .5 * V.z) * (wet * (1. - uDim) * lamps(p, b.r) * (.042 + .024 * film) * (1. - .35 * near) * (1. + .35 * pLean) * (.75 + .5 * d.b) * calm);      // on the nap of the grass, in the colour of the masts one looks at
  // a thin blanket of snow: grass where it is worn, trodden prints with a lit and a shaded side; red lines so everybody can still read the pitch
  if (uSnow > .5) {
    float e = .05, sx = marks(p + vec2(e, 0.)).a - down, sz = marks(p + vec2(0., e)).a - down, bare = clamp(.75 * smoothstep(.05, .45, tear) + (.48 - .16 * uSoak) * smoothstep(.42, 1., a.r * .7 + b.g * .3) * (.45 + .55 * smoothstep(.8, 1.4, l)), 0., 1.);
    vec3 s = vec3(.545, .590, .650) * (.92 + .10 * a.a + .06 * d.b) * (1. + .035 * pLean); s = mix(s, vec3(.300, .370, .455), down * .72); s *= 1. + clamp(sz * .55 - sx * .15, -.30, .30);
    c = mix(c * .75, s, (1. - bare) * (1. - .16 * down)); pN = normalize(vec3(sx * .7, 1., sz * .7));
  }
  // chalk is sprayed on leaves: up close it ends blade by blade, the gaps between them stay dark, and a little dust lies beside it
  vec3 to = lines(p); float dry = 1. - uSnow, ch = chalk(to + near * dry * ((d.b - .5) * .026 - clamp(l - 1., -.8, .8) * .010), fw) * worn(a, b, down, used(p)) * mix(.96 - .03 * dry, .98 - (.20 + .16 * dry) * (1. - smoothstep(.35, .85, l)), near);
  ch = max(ch, near * dry * (1. - .6 * wet) * .14 * smoothstep(.5, 1.3, l) * (1. - smoothstep(.06, .17, min(to.x, min(to.y, to.z))))); c = mix(c, lime() * mix(1., .78 + .22 * smoothstep(.5, 1.2, l), near), ch * (1. - .75 * soil));
  float track = smoothstep(0., .05, max(abs(p.x) - 55.5, abs(p.y) - 36.)); c = mix(c, vec3(.030, .040, .062) * (.85 + .3 * d.b), track);      // synthetic surround
  pN = normalize(mix(pN, vec3(0., 1., 0.), max(track * .9, ch * mix(.3, .9, afar)))); pTip = mix(pTip, 1., max(track, ch));      // chalk stays calm
  float once = masts() * (1. - min(2. * ch, 1.));      // in a night of rain grass without water on it is as matt as dry grass, and between the columns of the lamps the last grey goes: what is bright stays bright. Never on chalk
  pRough = mix(mix(.95, .56 - .12 * film, wet), .42, track); pSpec = mix(mix(.10, .34 + .22 * film - .24 * once * (1. - film), wet) * (1. + .4 * pLean), .8, track); pGlow *= (1. - track) * mix(1., pGlow.g / (pGlow.g + .006), once);      // the sheen lies on the bands that turn their backs to the eye, and in the rain where the water stands
  diffuseColor.rgb = c * (1. - .5 * under(p));
}`;
