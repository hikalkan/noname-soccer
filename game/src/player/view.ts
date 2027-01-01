import * as THREE from 'three';
import { loadPack, loadTexture, packGeometry, type Pack } from '../core/assets.ts';
import { Rig, newPose, type Pose } from './pose.ts';
import { numberTexture, shirtTexture, type Kit } from './kit.ts';
import { AT, CHANNELS, unpack } from './face.ts';
import { EYES, FILL, HEAD, persona, skull } from './visage.ts';
import { CLOTH, clothUniforms } from './cloth.ts';
import { Fingers, handOver } from './fingers.ts';
import { Armpits, hangOver } from './armpit.ts';
import { airU } from '../render/daylight.ts';

export interface Look { skin: number; hair: string | null; hairColor: string; beard: number; fade: number; boots: string; height: number; bulk: number; num: number; name: string; keeper?: boolean; band?: boolean; sleeves?: string; /** width of the jaw, chin, nose, cheeks: -1..1 */ face?: [number, number, number, number] }
export const HAIRS = ['crop', 'quiff', 'side', 'afro', 'curlytop', 'mohawk', 'bun', 'long'];
export const SKINS = ['#e4b69c', '#d1a083', '#bb8767', '#966547', '#6f4731', '#4a2f24'];

interface BodyAssets { pack: Pack; lod: THREE.BufferGeometry[]; /** eyes and teeth of each lod */ eyes: THREE.BufferGeometry[]; normal: THREE.Texture; mask: THREE.Texture; mask2: THREE.Texture; inv: THREE.Matrix4[] }
let BODY: BodyAssets, KEEPER: BodyAssets;
const HAIR: Record<string, THREE.BufferGeometry[]> = {};

/**
 * Eyes (region 5) and teeth (7) have a shader of their own, so their triangles move to the end of the index and the body stops before them. What
 * comes back draws only those, from the same buffers. The last corner says which region a triangle is, like the flat varying in the shader.
 */
function takeEyes(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const ix = g.index!.array as Uint32Array, region = g.attributes.region, body: number[] = [], own: number[] = [], e = new THREE.BufferGeometry();
  for (let i = 0; i < ix.length; i += 3) { const r = region.getX(ix[i + 2]); (r === 5 || r === 7 ? own : body).push(ix[i], ix[i + 1], ix[i + 2]); }
  ix.set(body); ix.set(own, body.length); g.setDrawRange(0, body.length);
  for (const k in g.attributes) e.setAttribute(k, g.attributes[k]); e.setIndex(g.index); e.setDrawRange(body.length, own.length); return e;
}

async function loadBody(tag: string): Promise<BodyAssets> {
  const [pack, normal, mask, mask2] = await Promise.all([loadPack(tag), loadTexture(`${tag}_normal.webp`), loadTexture(`${tag}_mask.webp`), loadTexture(`${tag}_mask2.webp`)]);
  const lod = ['lod0', 'lod1'].map((l) => {
    const g = packGeometry(pack, l); handOver(g, pack.bones); hangOver(g, pack.bones);
    const uv = g.attributes.uv.array as Uint16Array;
    for (let i = 1; i < uv.length; i += 2) uv[i] = 65535 - uv[i];
    return g;
  });
  return { pack, lod, eyes: lod.map(takeEyes), normal, mask, mask2, inv: Rig.inverses(pack.bones) };
}
export async function loadPlayers() {
  const [a, b, h] = await Promise.all([loadBody('player'), loadBody('keeper'), loadPack('hair')]);
  BODY = a; KEEPER = b;
  for (const k of HAIRS) HAIR[k] = [0, 1].map((l) => { const g = packGeometry(h, k + l), n = g.attributes.normal.array as Int16Array, e = new Float32Array(n.length / 4); for (let i = 0; i < e.length; i++) e[i] = (n[i * 4 + 3] / 32767) * 12; g.setAttribute('edge', new THREE.BufferAttribute(e, 1)); thinOut(g); return g; });      // edge: millimetres off the skin
}
/** The shells leave the skin as a ledge, like the rim of a helmet. Hair starts short: behind its line it may only grow thicker little by little. Once, while loading; the mesh keeps its size */
function thinOut(g: THREE.BufferGeometry) {
  const LINE = 0.3, NEAR = 18, SKULL = [0, 0.115, -0.01], p = g.attributes.position.array as Float32Array, n = g.attributes.normal.array as Int16Array, e = g.attributes.edge.array as Float32Array, ix = g.index!.array, from = new Float32Array(e.length);      // from: millimetres behind the line, along the skin. SKULL: its middle, seen from the joint
  for (let pass = 0; pass < 3; pass++) {      // on a steep ledge the way along the skin is a guess: measured again once most of it is gone
    from.fill(99); for (let round = 0; round < 6; round++) for (let i = 0; i < ix.length; i++) {
      const a = ix[i], b = ix[i % 3 === 2 ? i - 2 : i + 1]; if (e[b] <= LINE) { from[b] = 0; continue; }
      const way = Math.sqrt(Math.max(1e6 * ((p[a * 3] - p[b * 3]) ** 2 + (p[a * 3 + 1] - p[b * 3 + 1]) ** 2 + (p[a * 3 + 2] - p[b * 3 + 2]) ** 2) - (e[b] - e[a]) ** 2, 0)); from[b] = Math.min(from[b], e[a] <= LINE ? (way * (e[b] - LINE)) / (e[b] - e[a]) : from[a] + way);
    }
    for (let i = 0; i < e.length; i++) {
      const d = from[i], most = 0.4 + 0.42 * d + 0.03 * d * d; if (e[i] <= most) continue; const out = SKULL.map((s, c) => p[i * 3 + c] - s), k = ((e[i] - most) * 0.001) / Math.hypot(...out);
      for (let c = 0; c < 3; c++) p[i * 3 + c] -= out[c] * k; e[i] = most;
    }
  }
  const bent = new THREE.BufferGeometry().setAttribute('position', g.attributes.position).setIndex(g.index); bent.computeVertexNormals(); const m = bent.attributes.normal.array;
  for (let i = 0; i < e.length; i++) if (from[i] < NEAR) for (let c = 0; c < 3; c++) n[i * 4 + c] = Math.round(m[i * 3 + c] * 32767);
}

const REST = 'varying vec3 vRest; varying vec3 vRestN; varying vec4 vRestT;';
const VERT_HEAD = /* glsl */ `
attribute vec4 region;
uniform vec3 uSway; uniform float uFlap; uniform float uTime;
${REST} flat varying float vReg;${CLOTH.VERT}`;
const VERT_BODY = /* glsl */ `
vRest = position; vRestN = normal.xyz; vReg = region.x; transformed += gWarp;
{
  float r = region.x;
  float loose = 0.0;
  if (r > 0.5 && r < 1.5) loose = smoothstep(1.12, 0.86, position.y) + 0.55 * smoothstep(0.22, 0.33, abs(position.x)) * step(1.0, position.y);
  else if (r > 1.5 && r < 2.5) loose = 0.9 * smoothstep(0.86, 0.62, position.y);
  // skin hidden by the shorts is pulled in, so a high knee never pokes through the cloth
  if (r < 0.5) transformed -= normal.xyz * (0.021 * smoothstep(0.54, 0.612, position.y) + 0.010 * smoothstep(0.612, 0.68, position.y)) * smoothstep(1.02, 0.96, position.y) * step(abs(position.x), 0.26);
  // the waistband of the shorts hides under the shirt, whatever the hips do
  if (r > 1.5 && r < 2.5) transformed -= normal.xyz * 0.030 * smoothstep(0.842, 0.896, position.y);
  // and so is the upper arm inside the sleeve when the elbow bends
  if (r < 0.5) { float along = (abs(position.x) - 0.187 - position.y + 1.438) * 0.7071; transformed -= normal.xyz * 0.027 * smoothstep(0.216, 0.180, along) * smoothstep(-0.06, 0.0, along) * step(0.17, abs(position.x)) * step(1.0, position.y); }
  if (loose > 0.0) {
    float ph = dot(position, vec3(17.0, 9.0, 13.0));
    vec3 w = vec3(sin(uTime * 15.0 + ph), 0.4 * sin(uTime * 19.0 + ph * 1.3), sin(uTime * 17.0 + ph * 0.8 + 1.7));
    transformed += loose * (uSway + normal.xyz * w.x * 0.012 * uFlap + w * 0.007 * uFlap);
  }${CLOTH.VERT_FOLD}
}`;
/** what both shaders of a player need */
const FRAG_SHARED = /* glsl */ `
uniform vec3 uSkin;
${REST}
float gAO, gRough, gSkin, gPx;                                        // gPx: metres of him per pixel, fine detail fades out before it can flicker
float h31(vec3 p){ p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;
const FRAG_HEAD = FRAG_SHARED + /* glsl */ `
uniform sampler2D uKit, uNum, uMask, uMask2;
uniform vec3 uHair, uShorts, uSocks, uBand, uAccent, uNumCol, uBoot, uShirt2, uGlove, uSleeve;
uniform float uBeard, uFade, uWet, uTime, uKeeper, uDirt, uCaptain;
uniform vec2 uUp;                                                     // how far the left and the right arm are up, see armpit.ts
flat varying float vReg; float gReg, gCloth;
float grey(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
/** 1 for black, navy, purple, dark red and dark green, 0 for all that is as light as orange, yellow or white */
float dusky(vec3 c) { return 1. - smoothstep(.10, .38, grey(c)); }
/** metres that a trim of that width lacks to be a pixel and a half wide, never more than three centimetres. Only for one that is brighter than its cloth */
float grow(float wide, vec3 cloth) { return clamp(1.1 * gPx - wide, 0., .03) * smoothstep(.04, .12, grey(uAccent) - grey(cloth)); }
`;
/**
 * Dark kits from where the match is small, `worn`. A dark green shirt on a dark green lawn is told apart by what it wears and not by more light on it: that only brings the two nearer to each other. So everybody in dark cloth gets back what the
 * pixels take away, by one rule: his own trims and the thin bright lines of his pattern stay as wide as a pixel, and his form gets a little more contrast, most of it on green. It is all done to the colour of the cloth, so lamps, roof and
 * evening sun fall on it as on everything else. Nothing of it on skin, gloves, boots, on white, yellow and orange cloth, or in any close picture
 */
const FRAG_COLOR = /* glsl */ `
{
  vec4 mk = texture2D(uMask, vNormalMapUv);
  gReg = floor(vReg + 0.5); gAO = mk.r; gRough = 0.8; gSkin = 0.; gCloth = 0.; gSpec = 1.; gSoft = 0.; gBump = vec3(0.); gPx = length(fwidth(vRest));
  vec3 p = vRest, col = vec3(1.);
  float ax = abs(p.x);
  float far = smoothstep(14., 21., 2. * vViewPosition.z / projectionMatrix[1][1]), worn = 0.;      // metres the picture is high where he stands, as in fill(): 4.5 around a scorer, 12 in the close match camera, 25 in the wide one, 20 and more in the panorama
  // every texture fetch lives outside the branches: conditional fetches break the D3D11 shader compiler
  vec2 m2 = textureLod(uMask2, vNormalMapUv, max(2.2 * smoothstep(-.03, .03, vRest.z), log2(gPx * 400.))).rg;       // beard and hairline are painted with a hard edge, two millimetres a texel: on the face a softer copy, single hairs do the rest
  float back = step(vRestN.z + p.z * 3., 0.0);
  float isShort = step(1.5, gReg) * step(gReg, 2.5);
  vec2 kuv = vec2(mix(p.x, -p.x, back) / .9 + .5, 1. - (p.y - .84) / .72), kat = vec2((clamp(kuv.x, .002, .998) + back) * .5, clamp(kuv.y, .002, .998));
  vec3 kitCol = texture2D(uKit, kat).rgb, kitSoft = textureLod(uKit, kat, max(log2(gPx * 3200.), 0.)).rgb;      // kitSoft: the same place four pixels wide. The picture has 1138 texels a metre
  vec2 nq = mix(vec2((-p.x + .15) / .30, (1.425 - p.y) / .30), vec2((p.x - .062) / .10, (.79 - p.y) / .12), isShort);
  vec2 nin = step(vec2(0.), nq) * step(nq, vec2(1.));
  vec2 glyph = texture2D(uNum, vec2((clamp(nq.x, .004, .996) + isShort) * .5, clamp(nq.y, 0., 1.))).rg * nin.x * nin.y * mix(back, step(0., p.z), isShort);
  if (gReg < 0.5) {
    col = uSkin; gSkin = 1.;
    if (p.y > 1.415 && ax < .20) headSkin(p, p - HO, gPx, mk, m2, uHair, uBeard, uFade, uWet, col);
    else { col *= uTone * (.93 + .14 * vn(p * 70.)); gRough = mix(.62, .42, smoothstep(.10, .85, uWet)) + .08 * vn(p * 40.); gSpec = .72; }
    // captain / wrist tape
    if (ax > .5 && ax < .522 && p.y < 1.2) { col = mix(col, vec3(.92), uCaptain); }
  } else if (gReg < 1.5 || (gReg > 5.5 && gReg < 6.5)) {
    float u = (ax - .187) * .7071 - (p.y - 1.438) * .7071;       // along the arm
    if (gReg > 5.5 && u > .505) {                                  // keeper glove
      vec4 made = glove(p, u); col = uGlove * mix(.72, 1., made.z);          // grey foam in the palm, a white back
      col = mix(mix(mix(col, uShirt2, made.w), uSleeve, made.x), uShirt2, made.y);          // dark stretch cloth, a strap in the colour of his shirt
    } else {
      worn = far * dusky(uSleeve); vec3 line = kitCol - kitSoft;          // what is brighter than the cloth around it and thinner than its pixel has lost its colour to it. That comes back, but nothing gets brighter that is bright already
      col = min(kitCol + line * 1.6 * worn * smoothstep(.03, .08, grey(line)) * (1. - smoothstep(.18, .50, grey(kitCol))), 1.);
      if (gReg > 5.5) col = uSleeve;
      float slack = worn * grow(.024, uSleeve);                              // collar and cuffs grow over the shirt, with a softer edge
      float edge = gReg < 1.5 ? smoothstep(.1745 - 1.5 * slack, .1755 - .5 * slack, u) * step(.24, ax) : 0.;
      float neck = gReg < 1.5 ? smoothstep(.0008 + 1.5 * slack, -.0008 + .5 * slack, collar(p)) : 0.;
      col = mix(col, uAccent, max(edge, neck));
      col = mix(col, uAccent * .25, glyph.g * (1. - glyph.r) * .8); col = mix(col, uNumCol, glyph.r);
    }
  } else if (gReg < 2.5) {
    col = uShorts; worn = far * dusky(uShorts);
    float side = .5 * worn * grow(.048, uShorts), hem = worn * grow(.025, uShorts);
    float sd = smoothstep(.0245 + 1.5 * side, .0235 + .5 * side, abs(p.z + .002)) * step(.12, ax);
    col = mix(col, uAccent, sd);
    col = mix(col, uAccent, smoothstep(.638 + 1.5 * hem, .636 + .5 * hem, p.y) * .9);
    col = mix(col, uAccent, glyph.r);
  } else if (gReg < 3.5) {
    col = uSocks; worn = far * dusky(uSocks);
    float b = step(.422, p.y) + step(.385, p.y) * step(p.y, .400) + step(.355, p.y) * step(p.y, .370);
    col = mix(col, uBand, clamp(b, 0., 1.)) * .92;
  } else {
    float sole = smoothstep(.0215, .0195, p.y);
    float bolt = step(abs(fract((p.z * 9. + p.y * 5.)) - .5), .13) * step(.028, p.y) * step(p.y, .072) * step(-.02, p.z) * step(p.z, .07) * step(.5, abs(vRestN.x));
    col = mix(uBoot, vec3(.02), bolt);
    float mid = abs(ax - .1155), sewn = max(smoothstep(-.0006, .0006, p.z - .112 + mid * .7), smoothstep(.0006, -.0006, p.z + .018 - (p.y - .05) * .55));
    col *= 1. - .16 * sewn;                                        // toe cap and heel counter, a layer of their own
    vec4 tie = laces(p); float inside = tie.w * smoothstep(.0118, .0108, mid);          // the tongue in the shade between the two rows of eyelets
    col = mix(col, uBoot * .30 + .004, inside); col = mix(col, vec3(.09), tie.z);
    col = mix(col, vec3(.80) * tie.y, mix(.62 * tie.w * smoothstep(.020, .014, mid), tie.x, smoothstep(.0060, .0025, gPx)));          // crossing laces, from afar as bright as all of them together
    col = mix(col, uAccent * .8 + .02, sole); col = mix(col, vec3(.42), smoothstep(.0090, .0070, p.y) * .8);          // a dark plate, studs with pale tips
  }
  tailor(p, glyph.r * step(.5, gReg), col);
  // turf + sweat stains accumulated during the match
  float dn = vn(p * 21. + 3.) * .6 + vn(p * 63.) * .4;
  float dirt = uDirt * smoothstep(.36, .92, dn) * smoothstep(.80, .38, p.y) * step(gReg, 4.5);
  col = mix(col, col * .45 + vec3(.050, .072, .016), dirt * .62);
  if (worn > 0.) {          // the form of dark cloth: what looks up to the lamps a little lighter, the rest deeper in its own tone, most where it is as green as the lawn and not at all where it is nearly black. And a narrow edge on top, as the lamps leave it on any polyester
    vec3 n = normalize(vNormal); float deep = worn * dusky(col), up = smoothstep(.15, .75, dot(n, viewMatrix[1].xyz)), rim = 1. - clamp(dot(n, normalize(vViewPosition)), 0., 1.), lawn = smoothstep(.2, .5, 1. - max(col.r, col.b) / max(col.g, .002));
    col *= 1. + deep * mix(-(.10 + .22 * lawn) * smoothstep(.01, .05, grey(col)), .08, up);
    col += deep * .10 * rim * rim * rim * up * mix((col + .02) / (max(col.r, max(col.g, col.b)) + .02), vec3(1.), .5);
  }
  gAO = mix(1., gAO, .92);
  gAO += (1. - gAO) * (1. - gAO) * .42 * (step(.5, gReg) * step(gReg, 2.5) + step(5.5, gReg));          // baked with his arms and legs hanging: in armpit, crotch and hem it is never as black as that, thin cloth lets light through
  gAO = mix(gAO, 1., .75 * (p.x > 0. ? uUp.x : uUp.y) * smoothstep(.17, .05, length(vec2(ax - .205, p.y - 1.33))) * (step(.5, gReg) * step(gReg, 1.5) + step(5.5, gReg)));          // and an arm that is up has opened its armpit: the shade it was baked with is gone, and stretched to the sleeve it would look like a hole
  diffuseColor.rgb = col;
}`;

// ---- the small shader: eyes and teeth, nothing else. A triangle is wholly one or the other, so its region need not be flat
const EYES_VERT_HEAD = /* glsl */ `
attribute vec4 region; ${REST} varying float vReg;`;
const EYES_VERT_BODY = 'vRest = position; vRestN = normal.xyz; vReg = region.x; transformed += gWarp;';
const EYES_FRAG_HEAD = FRAG_SHARED + /* glsl */ `
varying float vReg; const float gCloth = 0.;
`;
const EYES_COLOR = /* glsl */ `
{
  vec3 f = vRest - HO; gBump = vec3(0.); gEye = 0.; gPx = length(fwidth(vRest));
  vec3 V = normalize(vViewPosition), n = normalize(vNormal), t = normalize(vTangent), rn = normalize(vRestN), rt = normalize(vRestT.xyz);          // n and t are where rn and rt have turned to: so the look into his eye turns back with them
  if (vReg > 6.5) diffuseColor.rgb = teeth(f, gPx); else diffuseColor.rgb = eyeball(f, gPx, uSkin * uTone, rn * dot(V, n) + rt * dot(V, t) + cross(rn, rt) * dot(V, cross(n, t)));
  gAO = mix(1., gAO, .92);
}`;

// ---- light, the same for both
const RELIEF = /* glsl */ `
          vec3 rt = normalize(vRestT.xyz), rb = cross(normalize(vRestN), rt) * vRestT.w; if (dot(gBump, gBump) > 0.) normal = normalize(normal - tbn[0] * dot(gBump, rt) - tbn[1] * dot(gBump, rb));`;
const FRAG_AO = /* glsl */ `
        vec3 occ = mix(vec3(gAO), pow(vec3(max(gAO, .001)), vec3(.55, .90, 1.)), gSkin);      // light that gets lost in a fold of skin comes back red
        { float gl = dot(reflectedLight.indirectDiffuse, vec3(.33, .34, .33)); reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, vec3(gl) * vec3(1.10, .97, .93) * diffuseColor.rgb / max(dot(diffuseColor.rgb, vec3(.33, .34, .33)), .02), gSkin * .75); }      // the lawn must not paint faces green
        reflectedLight.indirectDiffuse *= occ; reflectedLight.indirectSpecular *= gAO * gAO * gSpec; reflectedLight.directDiffuse *= mix(vec3(1.), occ, .55); reflectedLight.directSpecular *= gAO * gSpec;`;
const FRAG_RIM = /* glsl */ `
        float ndv = clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
        float fr = pow(1. - ndv, 3.);
        vec3 dl = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
        outgoingLight += gSkin * dl * vec3(.26, .085, .045) * (fr * .9 + .06) + gCloth * dl * fr * .55;
        // floodlight rim from behind and above: lifts everybody off the grass
        float close = 1. - smoothstep(.0008, .0026, gPx);
        { vec3 up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); float rim = pow(1. - ndv, 2.6) * smoothstep(-.25, .75, dot(normal, up)) * mix(1., .35 * min(1.25 * gSpec, 1.), close * gSkin); outgoingLight += (dl * 1.1 + vec3(.05, .058, .075)) * rim * 1.15 * gAO; }`;

const envTint = { value: new THREE.Color(1, 1, 1) };
export const playerUniforms = { uTime: { value: 0 }, uWet: { value: 0.35 }, envTint };

export function bodyMaterial(k: Kit, look: Look, assets: BodyAssets, shirt: THREE.Texture) {
  const c = (s: string) => ({ value: new THREE.Color(s) });
  const u: Record<string, THREE.IUniform> = {
    uKit: { value: shirt }, uNum: { value: numberTexture(look.num, look.name) }, uMask: { value: assets.mask }, uMask2: { value: assets.mask2 },
    uSkin: c(SKINS[look.skin]), uHair: c(look.hairColor), uShorts: c(k.shorts), uSocks: c(k.socks), uBand: c(k.sockBand), uAccent: c(k.accent), uNumCol: c(k.number),
    uBoot: c(look.boots), uShirt2: c(k.shirt2), uGlove: c('#f2f4f6'), uSleeve: c(k.shirt), uBeard: { value: look.beard }, uFade: { value: look.fade }, uKeeper: { value: look.keeper ? 1 : 0 },
    uDirt: { value: 0 }, uCaptain: { value: look.band ? 1 : 0 }, uSway: { value: new THREE.Vector3() }, uFlap: { value: 0 }, uUp: { value: new THREE.Vector2() }, uTime: playerUniforms.uTime, uWet: playerUniforms.uWet, uFlood: airU.uFlood, ...clothUniforms(), ...persona(look),
  };
  return playerMaterial('player', u, assets.normal, { ...HEAD, FRAG: HEAD.FRAG + CLOTH.FRAG }, { vertHead: VERT_HEAD, vert: VERT_BODY, fragHead: FRAG_HEAD, color: FRAG_COLOR, normal: `#include <normal_fragment_maps>
        { float nl = dot(normal, normal); if (!(nl > .01 && nl < 4.)) normal = normalize(vNormal);
          if (gSoft > 0.) normal = normalize(mix(normal, normalize(vNormal), gSoft));${RELIEF} }` });
}
/** eyes and teeth of the man whose uniforms these are. They have no baked relief: nobody reads that texture, but only with one does three hand out the tangents */
export const eyesMaterial = (u: Record<string, THREE.IUniform>, assets: BodyAssets) => playerMaterial('player eyes', u, assets.normal, EYES, { vertHead: EYES_VERT_HEAD, vert: EYES_VERT_BODY, fragHead: EYES_FRAG_HEAD, color: EYES_COLOR, normal: `{${RELIEF} }` });

/** `key` names the program: all players share one per key, so whatever differs between two men has to be a uniform */
function playerMaterial(key: string, u: Record<string, THREE.IUniform>, relief: THREE.Texture, part: typeof HEAD, own: Record<'vertHead' | 'vert' | 'fragHead' | 'color' | 'normal', string>) {
  const m = new THREE.MeshStandardMaterial({ normalMap: relief, normalScale: new THREE.Vector2(1.25, 1.25), metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + own.vertHead + part.VERT).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>' + part.VERT_NORMAL).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + own.vert);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + own.fragHead + part.FRAG).replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>' + part.FRAG_LIGHT)
      .replace('#include <map_fragment>', own.color)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', own.normal)
      .replace('#include <aomap_fragment>', FRAG_AO)
      .replace('#include <opaque_fragment>', `${FRAG_RIM}
        ${part.FRAG_LAMP}
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => key;
  m.userData.u = u;
  return m;
}

/** Hair takes light like a bundle of fibres and not like a varnished shell: two soft bands across the strands, a pale one and one in the colour of the hair, as strong as the lamp they come from and gone in its shade, and what is behind him shines through the thin edge. Dry hair is dull, only rain makes the bands narrow and bright. Curls have no bands */
const HAIR_LIGHT = /* glsl */ `
vec3 gStrand; float gLock, gWet;
void RE_Direct_Hair(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec3 L = directLight.direction, H = normalize(L + geometryViewDir), c = material.diffuseColor; float d = dot(geometryNormal, L), thin = 1. - clamp(dot(geometryNormal, geometryViewDir), 0., 1.);
  #ifdef CURLS
  vec2 k = vec2(0., mix(.7, 1.2, gWet) * pow(max(dot(geometryNormal, H), 0.), mix(9., 26., gWet))); d -= .12;      // they stand in each other's shade
  #else
  vec2 k = vec2(dot(normalize(gStrand + geometryNormal * .10), H), dot(normalize(gStrand - geometryNormal * .12), H)); k = pow(max(1. - k * k, 0.), mix(vec2(26., 7.), vec2(48., 12.), gWet));
  #endif
  reflectedLight.directDiffuse += directLight.color * max((d + .20) / 1.44, 0.) * BRDF_Lambert(c);
  reflectedLight.directSpecular += directLight.color * (smoothstep(-.1, .6, d) * (k.x * mix(.012, .045, gWet) + k.y * (c * .16 + mix(.022, .034, gWet))) * (.15 + 1.7 * gLock * gLock) + (c * .25 + .005) * thin * thin * max(-dot(L, geometryViewDir), 0.));
}
#undef RE_Direct
#define RE_Direct RE_Direct_Hair
`;
const hairMats = new Map<string, THREE.MeshStandardMaterial>();
function hairMaterial(color: string, curls: boolean) {
  const key = color + curls; let m = hairMats.get(key);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({ color, roughness: 0.6, side: THREE.DoubleSide, alphaToCoverage: true }); if (curls) m.defines = { ...m.defines, CURLS: '' };
  m.onBeforeCompile = (s) => {
    s.uniforms.uWet = playerUniforms.uWet; s.uniforms.uFlood = airU.uFlood;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float edge; varying vec3 vRest, vStr; varying float vEdge;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vRest = position; vEdge = edge; { vec3 a = position - vec3(0., .235, -.03); vStr = normalMatrix * (a - normal * dot(a, normal)); }`);      // the strands run away from the whirl on the crown
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRest, vStr; varying float vEdge; uniform float uWet;
      float hh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float hn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }`)
      .replace('#include <map_fragment>', `
      #ifdef CURLS
      float px = length(fwidth(vRest)), st = hn(vRest.xy * 330. + vRest.z * 90.) * .5 + hn(vRest.zy * 330. + vRest.x * 90. + 9.) * .5; st = .5 + (st - .5) * 1.5 * (1. - smoothstep(.2, .8, px * 330.)); float fray = st * mix(1.1, 3.2, smoothstep(.055, .090, vRest.z));      // cropped sides are two millimetres thin: only the line itself may fray, or skin shows through like holes
      #else
      vec2 hp = vRest.xz + vec2(0., .036); float ha = atan(hp.x, hp.y), hr = length(hp) * 20. + vRest.y * 15.;            // strands run away from the whirl on the crown
      vec3 fa = 1. - smoothstep(.25, .85, vec3(26., 67., 160.) * length(fwidth(vRest)) / (length(hp) + .003));                    // strands thinner than a pixel melt into their average
      vec3 lock = (vec3(hn(vec2(ha * 26., hr)), hn(vec2(ha * 67. + 3., hr * 1.7)), hn(vec2(ha * 160. + 7., hr * 2.6))) - .5) * fa;
      float st = .5 + dot(lock, vec3(.60, .50, .40)), fray = clamp(.5 + dot(lock, vec3(.70, .75, .90)), 0., 1.) * mix(2.9, 5.8, smoothstep(.028, .080, vRest.z));       // over the forehead single hairs of every length, fewer and fewer down the temple, elsewhere it is cut short
      #endif
      float soft = max(.18, fwidth(vEdge) * .6); diffuseColor.a = smoothstep(-soft, soft, vEdge - fray + .32); if (diffuseColor.a < .3) discard;      // frayed edges instead of a helmet rim. What is left of a pixel there goes to its samples: no blending, no second draw
      gWet = smoothstep(.4, .85, uWet); st = clamp(.5 + (st - .5) * (1. + .5 * gWet), 0., 1.);                                       // rain gathers it in dark strands
      diffuseColor.rgb = (diffuseColor.rgb + .004) * (.45 + 1.1 * st) * mix(.64, 1., smoothstep(.3, 6.5, vEdge)) * (1. - .35 * gWet);          // darker at the roots, where it runs into the painted scalp`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = .66 + .28 * st - .15 * gWet;')
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>' + FILL + HAIR_LIGHT)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular *= .07 + .32 * st;')
      .replace('#include <opaque_fragment>', `{ vec3 V = normalize(vViewPosition), soft = fill(normal, V); float thin = 1. - clamp(dot(normal, V), 0., 1.); outgoingLight += soft * (.75 * diffuseColor.rgb + .16 * gEdge * gLock * thin * thin); }      // the masts behind him catch single strands along the outline, black hair too
      #include <opaque_fragment>`)
      .replace('#include <normal_fragment_maps>', `
      vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float hx = dFdx(st), hy = dFdy(st);
      vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float dt = dot(dpx, r1);
      vec3 bn = abs(dt) * normal - sign(dt) * (hx * r1 + hy * r2) * .0012; float bl = dot(bn, bn); normal = bl > 1e-24 ? bn / sqrt(bl) : normal;
      gLock = st; gStrand = normalize(vStr + (st - .5) * .35 * length(vStr) * normal + 1e-5);`);
  };
  m.customProgramCacheKey = () => 'hair' + curls;
  hairMats.set(key, m);
  return m;
}

/** m from the hips, before he is scaled: no skin gets further away in any pose, because bones do not grow. tools/playersphere.ts adds them up for every corner of both bodies */
const REACH = 1.5;

/** one picture for everybody in the same shirt. The last one who takes it off frees it: a club that has left the ground leaves nothing on the GPU */
const shirts = new Map<Kit, { map: THREE.Texture; worn: number }>(), FACE_UNIFORMS = ['uMouth', 'uBrows', 'uLids', 'uMood'];

export class PlayerView {
  root = new THREE.Group();
  rig: Rig;
  mesh: THREE.SkinnedMesh;
  /** his eyes and teeth: the last triangles of the same mesh, on the same bones, in a small shader of their own */
  eyes: THREE.SkinnedMesh;
  hair?: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  pose: Pose = newPose();
  private a: BodyAssets;
  constructor(public kit: Kit, public look: Look) {
    const a = (this.a = look.keeper ? KEEPER : BODY);
    this.rig = new Rig(a.pack.bones);
    let sh = shirts.get(kit);
    if (!sh) shirts.set(kit, (sh = { map: shirtTexture(kit), worn: 0 })); sh.worn++;
    this.mat = bodyMaterial(kit, look, a, sh.map);
    this.mesh = new THREE.SkinnedMesh(a.lod[0], this.mat); this.eyes = new THREE.SkinnedMesh(a.eyes[0], eyesMaterial(this.u, a));
    this.mesh.castShadow = this.mesh.receiveShadow = this.eyes.receiveShadow = true;
    // Every camera and every lamp asks for itself whether he can be in its picture. The ball around him has the hips' own position as its middle, so it is where he is, in a dive and in a replay too, and nobody has to move it
    this.mesh.boundingSphere = this.eyes.boundingSphere = new THREE.Sphere(this.rig.bones.root.position, REACH);     // without one three skins every vertex on the processor to find it
    this.mesh.frustumCulled = this.eyes.frustumCulled = false; this.mesh.onAfterRender = () => { this.mesh.frustumCulled = this.eyes.frustumCulled = true; };     // his first picture draws him wherever he is: his name and number go to the GPU behind the loading screen and not in the middle of an attack
    this.eyes.renderOrder = 1;                                                          // after all the bodies: two shaders, two changes, not two for every man
    this.mesh.onBeforeShadow = () => this.mesh.geometry.setDrawRange(0, Infinity);      // a shadow has no colours: eyes and teeth fall into it with the body, in one draw
    this.mesh.onAfterShadow = () => this.mesh.geometry.setDrawRange(0, this.eyes.geometry.drawRange.start);
    this.mesh.add(this.eyes); this.root.add(this.rig.bones.root, this.mesh);
    const { list, by } = this.rig.bones, small = (this.rig.fingers = new Fingers([by.handL, by.handR], a.pack.bones)), pits = new Armpits(by, a.pack.bones), bones = new THREE.Skeleton([...list, ...small.list, ...pits.list], [...a.inv.map((m) => m.clone()), ...small.inverses, ...pits.inverses]); for (const m of [this.mesh, this.eyes]) m.bind(bones, new THREE.Matrix4());
    this.u.uUp.value = pits.up;
    if (look.hair) {
      this.hair = new THREE.Mesh(HAIR[look.hair][0], hairMaterial(look.hairColor, look.hair === 'afro' || look.hair === 'curlytop'));
      this.hair.castShadow = true;
      this.rig.bones.by.head.add(this.hair);
    }
    this.root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk);
    this.rig.bones.by.head.scale.set(...skull(look));
  }
  get u() { return this.mat.userData.u as Record<string, THREE.IUniform>; }
  /** what the mood does to the neck, -1..1: chin down, head to his left; the body takes it from here */ nod = 0; tilt = 0; private ch = new Float32Array(CHANNELS.length);
  /** a face as it was recorded: packed numbers from offset o */
  express(v: ArrayLike<number>, o: number) { unpack(v, o, this.ch); this.show(this.ch); }
  /** the channels of player/face.ts, in their order */
  show(c: ArrayLike<number>) { FACE_UNIFORMS.forEach((n, i) => (this.u[n].value as THREE.Vector4).set(c[i * 4], c[i * 4 + 1], c[i * 4 + 2], c[i * 4 + 3])); this.nod = c[AT.nod]; this.tilt = c[AT.tilt]; }
  setLod(l: 0 | 1) { if (this.mesh.geometry !== this.a.lod[l]) { this.mesh.geometry = this.a.lod[l]; this.eyes.geometry = this.a.eyes[l]; if (this.hair) this.hair.geometry = HAIR[this.look.hair!][l]; } }
  dispose() {
    (this.u.uNum.value as THREE.Texture).dispose(); this.mat.dispose(); (this.eyes.material as THREE.Material).dispose(); this.mesh.skeleton.dispose();
    const sh = shirts.get(this.kit); if (sh && !--sh.worn) { sh.map.dispose(); shirts.delete(this.kit); }
  }
}
