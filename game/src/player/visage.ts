import * as THREE from 'three';
import '../render/daylight.ts';      // gives every lit shader sunlight(), which FILL asks for the shadow of the roof

/**
 * The head: one sculpt for everybody, so everything that makes a man and a moment is done here. The vertex shader gives each player his own bones
 * and lets the muscles pull, the fragment shader paints skin, brows, beard, lips, eyes and teeth in the space of the resting head.
 * Lengths are metres, seen from the middle between the eyes (HO); x grows towards his left, z out of the face. The sculpt itself is art/body.py.
 * HEAD goes into the shader of the whole man, EYES into a small one for his eyes and teeth. Keep them apart: with both in one shader the D3D11
 * compiler gives up ("optimization did not converge") and Chrome stands still for half a minute.
 */
export interface Traits { skin: number; beard: number; num: number; hair?: string | null; /** width of the jaw, chin, nose, cheeks: -1..1 */ face?: [number, number, number, number] }

const SHARED = /* glsl */ `
uniform vec4 uMouth, uBrows, uLids, uMood;        // jaw, corners, width, upper lip | inner brow, outer brow, frown, lower lip | upper and lower lid (radians), gaze | blood, lopsided, cross-eyed, cheeks
uniform vec4 uBuild[5];                           // jaw, chin, nose, cheeks | width of the chin, brow ridge, lips, length | tilt of the eyes, distance of the brows, width of nose and mouth | cheekbones, bridge of the nose, ears, corners of the mouth | tip and hump of the nose, bow of the lips, fold below them
const vec3 HO = vec3(0., 1.705, .004), EYE = vec3(.0318, 0., .0672);
float sq(float a) { return a * a; }
/** 0: eyes open, 1: closed */
float shut() { return smoothstep(.10, .45, uLids.x); }
/** a soft ball of influence, on both halves of the face */
float ball(vec3 q, vec3 c, vec3 r) { vec3 d = (vec3(abs(q.x), q.yz) - c) / r; return exp(-dot(d, d)); }
/** turns v like the eye that looks along (gaze, 1) instead of straight ahead */
vec3 look(vec3 v, float side) { vec3 g = normalize(vec3(uLids.z - side * uMood.z, uLids.w, 1.)), a = vec3(-g.y, g.x, 0.); return v * g.z + cross(a, v) + a * dot(a, v) / (1. + g.z); }
`;

/** bone moves skin and teeth alike */
const VERT_BONE = /* glsl */ `
vec3 gWarp;
/** a turn about the jaw joint, w: how much of this point hangs on the lower jaw. The lips are sculpted 4 mm apart, so a closed mouth is a small turn upwards */
vec3 jaw(vec3 q, float w) {
  float a = w * smoothstep(-.014, .022, q.z) * smoothstep(-.158, -.120, q.y + .25 * (.075 - q.z)) * (.0447 - uMouth.x * .42), c = cos(a), s = sin(a); vec2 d = q.yz - vec2(-.020, -.004); return vec3(0., d.x * c + d.y * s - d.x, d.y * c - d.x * s - d.y);
}
/** longer or shorter below the nose */
float stretch(vec3 q) { return (q.y + .040) * uBuild[1].w * .075 * smoothstep(-.036, -.058, q.y) * smoothstep(-.035, .020, q.z); }
`;

const VERT = /* glsl */ `
/** how much of the skin hangs on the lower jaw */
float hangs(vec3 q) {
  float m = q.y + .0702 + .0228 * (q.z + .004), ax = abs(q.x), k = smoothstep(.019, .040, ax), up = max(uMouth.y, 0.), part = smoothstep(.03, .18, uMouth.x);          // m: height over the line between the lips
  float w = smoothstep(mix(.0009, .030, k), mix(-.0009, -.036, k), m + .022 * up * k * part * (1. - smoothstep(.036, .058, ax)));          // a smile hangs its corners on the cheeks, not on the jaw
  return w * (1. - (.52 + .30 * up) * part * smoothstep(.0075, .0265, ax) * (1. - smoothstep(.030, .050, ax)) * smoothstep(-.034, -.004, m));          // the lower lip is a bow between them, not a drawer
}

/** the bones he was born with; the first terms take back what the sculpt overdid for everybody */
vec3 build(vec3 q) {
  vec4 a = uBuild[0], b = uBuild[1], c = uBuild[2], d = uBuild[3], e = uBuild[4]; float ax = abs(q.x), sx = clamp(q.x / .006, -1., 1.); vec3 o = vec3(0., stretch(q), 0.);
  o += ball(q, vec3(.064, -.052, .042), vec3(.028, .027, .034)) * (.0064 + .0036 * a.w) * vec3(sx, 0., .25);                         // cheeks: no more hollows, unless he is a lean one
  o += ball(q, vec3(.062, -.014, .036), vec3(.017, .014, .028)) * (-.0026 + .0024 * d.x) * vec3(sx, 0., .35);                        // cheekbones
  o += (ball(q, vec3(.057, -.039, .054), vec3(.016, .017, .022)) - ball(q, vec3(.060, -.017, .072), vec3(.014, .012, .017))) * (.0044 - .0009 * d.x - .0012 * a.w) * vec3(sx * .5, 0., 1.);       // below them no ledge: what sticks out fills the hollow
  o.z += .0021 * ball(q, vec3(.0325, -.0645, .0725), vec3(.0062, .0085, .0130)) + .0022 * ball(q, vec3(.0275, -.0700, .0750), vec3(.0046, .0080, .0110)) - .0017 * ball(q, vec3(.0200, -.0700, .0850), vec3(.0050, .0078, .0100));       // lips run out into the cheek, there is no pit beside them
  o += ball(q, vec3(.056, -.074, .004), vec3(.022, .026, .032)) * (-.0012 + .0060 * a.x) * vec3(sx, 0., 0.);                         // angle of the jaw
  o += ball(q, vec3(.041, -.100, .040), vec3(.020, .020, .034)) * (-.0008 + .0042 * a.x) * vec3(sx, -.25, 0.);
  o += ball(q, vec3(0., -.112, .073), vec3(.026, .020, .030)) * vec3(0., .0016 - .0046 * a.y + .0016 * b.x, .0026 * a.y);            // chin: a broad one is flat below, a narrow one runs to a point
  o.z -= .0019 * e.w * ball(q, vec3(0., -.0925, .0800), vec3(.0170, .0080, .0160));                                                  // the fold between it and the lower lip
  o += ball(q, vec3(.018, -.111, .066), vec3(.013, .018, .028)) * .0046 * b.x * vec3(sx, 0., .15);
  o += ball(q, vec3(0., -.036, .103), vec3(.016, .019, .018)) * vec3(0., .0026 * e.x - .0030 * a.z, .0044 * a.z);                   // nose: length and where its tip looks, wings, bridge
  o.z += .0022 * e.y * ball(q, vec3(0., -.0190, .0970), vec3(.0085, .0095, .0150)); o.x -= sx * .0010 * e.y * ball(q, vec3(.0070, -.0375, .1000), vec3(.0065, .0080, .0120));       // a hump with a slim tip, or a hollow with a round one
  o += ball(q, vec3(.0130, -.0400, .0910), vec3(.0085, .0100, .0160)) * (.0002 + .0030 * c.z) * vec3(sx, 0., 0.);
  o += ball(q, vec3(.0070, -.0080, .0880), vec3(.0080, .0190, .0150)) * (.0004 + .0013 * c.z) * vec3(sx, 0., 0.) + ball(q, vec3(0., -.0090, .0930), vec3(.0110, .0130, .0170)) * .0027 * d.y * vec3(0., 0., 1.);
  o += ball(q, vec3(.026, .0185, .0800), vec3(.027, .0100, .0210)) * vec3(0., -.0018 * b.y, .0015 + .0026 * b.y);                    // the ridge that shades the eyes
  o += ball(q, vec3(.021, -.0135, .0800), vec3(.013, .0065, .0180)) * vec3(0., 0., -.0011) + ball(q, vec3(.0150, .0030, .0830), vec3(.0070, .0110, .0140)) * vec3(0., 0., -.0014 - .0006 * b.y);
  float lip = exp(-sq(q.x / .021)) * smoothstep(.066, .080, q.z), bow = e.z * (1. - smoothstep(.1, .6, uMouth.y)); o += lip * ((.10 + b.z + .35 * bow) * exp(-sq((q.y + .0645) / .0055)) * vec3(0., .0013, .0017) + (.10 + b.z - .35 * bow) * exp(-sq((q.y + .0805) / .0060)) * vec3(0., -.0013, .0020));
  o.y -= .0014 * bow * lip * exp(-sq(q.x / .0085) - sq((q.y + .0715) / .0090));                                                      // the line between them dips in the middle or arches: both lips go together, or the mouth would open. A smile pulls it straight
  o.x += q.x * c.w * .13 * exp(-sq((q.y + .0715) / .0150)) * smoothstep(.050, .070, q.z) * (1. - smoothstep(.030, .046, ax));
  o += ball(q, vec3(.0270, -.0712, .0765), vec3(.0105, .0095, .0200)) * vec3(0., -.0019 + .0018 * d.w, .0012);                                                                                         // nobody smirks without a reason
  o.x += sx * .0045 * d.z * smoothstep(.0745, .0900, ax) * smoothstep(-.052, -.030, q.y);
  return o;
}

/** what the muscles do to it */
vec3 mimic(vec3 q) {
  float ax = abs(q.x), sx = clamp(q.x / .006, -1., 1.), lean = 1. + uMood.y * clamp(q.x / .024, -1., 1.), open = uMouth.x, up = max(uMouth.y, 0.) * mix(1., lean, .6), down = max(-uMouth.y, 0.) * lean, wide = max(uMouth.z, 0.), kiss = max(-uMouth.z, 0.), lift = uMouth.w * lean, low = max(uBrows.w, 0.), press = max(-uBrows.w, 0.); vec3 o = vec3(0.);
  float line = q.y + .0702 + .0228 * (q.z + .004), front = smoothstep(.058, .076, q.z), mid = exp(-sq(q.x / .020) - sq((q.y + .0715) / .0115)) * front;
  o += ball(q, vec3(.0268, -.0715, .0760), vec3(.0140, .0130, .0230)) * (up * vec3(sx * .0046, .0078, -.0030) + down * vec3(sx * .0012, -.0070, -.0008) + wide * vec3(sx * .0064, .0004, -.0036) + kiss * vec3(sx * -.0080, 0., .0034));       // corners of the mouth
  o += mid * vec3(0., -clamp(line / .003, -1., 1.) * (.0013 * press - .0009 * kiss + .0008 * (1. - smoothstep(0., .06, open + lift + low))), .0048 * kiss - .0026 * press - .0016 * wide - .0013 * up);
  float thin = min(.5 * up + .6 * wide, 1.) * exp(-sq(q.x / .0240)) * front; o.y += thin * (-.30 * max(line - .0020, 0.) * (1. - smoothstep(.0085, .0170, line)) + .26 * max(-line - .0020, 0.) * (1. - smoothstep(.0100, .0180, -line)));       // stretched lips are thin lips
  o += exp(-sq(q.x / (.0215 + .0075 * min(up, 1.))) - sq((q.y + .0655) / .0095)) * (1. - .14 * up * exp(-sq(q.x / .0105))) * front * smoothstep(-.001, .002, line) * vec3(0., .0044 * lift + .0012 * open + .0012 * up, .0004 * lift);          // a smile is lifted over the canines, not under the nose
  o += exp(-sq(q.x / .0190) - sq((q.y + .0790) / .0085)) * front * smoothstep(.001, -.002, line) * vec3(0., -.0040 * low - .0010 * open, .0006 * low);
  o += ball(q, vec3(.0135, -.0405, .0900), vec3(.0100, .0110, .0180)) * vec3(sx * (.0014 * lift + .0007 * open), .0024 * lift, 0.);                                                                       // wings of the nose
  o += ball(q, vec3(.0410, -.0310, .0700), vec3(.0240, .0200, .0300)) * (up * vec3(sx * .0018, .0046, .0044) + uMood.w * vec3(0., .0026, .0018));                                                          // cheeks
  o.x -= sx * .0030 * open * (1. - .9 * min(up, 1.)) * ball(q, vec3(.0580, -.0640, .0480), vec3(.0220, .0260, .0300)); o += ball(q, vec3(0., -.0995, .0760), vec3(.0180, .0110, .0200)) * (press + down) * vec3(0., .0019, .0013);   // the chin bunches up
  float h = q.y - .0180, fall = exp(-sq(h / (h > 0. ? .0260 : .0110))) * smoothstep(.026, .050, q.z), inner = exp(-sq((ax - .0130) / .0140)) * fall, outer = exp(-sq((ax - .0400) / .0170)) * fall, bi = uBrows.x, bo = uBrows.y * (1. - .8 * uMood.y * sx);
  o.y += inner * bi * (bi > 0. ? .0062 : .0050) + outer * bo * (bo > 0. ? .0066 : .0040); o.z += .0018 * (inner * max(-bi, 0.) + .6 * outer * max(-bo, 0.)); o.x -= sx * .0036 * uBrows.z * inner;
  return o;
}

/** the lids are a shell around the eyeball: they slide over it and never cut into it. Towards the corners the opening is lower and they have less far to go */
float gDome;                                      // how much of this point is a closed lid: a smooth dome, whatever crease was there before
vec3 lids(vec3 q) {
  float s = q.x < 0. ? -1. : 1.; vec3 e = vec3(q.x * s, q.yz) - EYE, e0 = e; float near = (1. - smoothstep(.0086, .0162, abs(e.x))) * (1. - smoothstep(.0260, .0360, length(e.yz))) * smoothstep(-.001, .004, e.z); gDome = 0.; if (near <= 0.) return vec3(0.);
  float top = smoothstep(-.07, .09, atan(e.y, max(e.z, .0075)) - .09 * e.x / .0146 + .03), t = uBuild[2].x * .11 * near, c = cos(t), n = sin(t); e.xy = vec2(e.x * c - e.y * n, e.x * n + e.y * c);          // top: which lid it belongs to is settled before the eye tilts
  float h = atan(e.y, max(e.z, .0075)), a = near * mix(-uLids.y * (1. - smoothstep(.40, 1.10, -h)), uLids.x * (1. - smoothstep(.28, .80, h)), top);
  c = cos(a); n = sin(a); e.yz = vec2(e.y * c - e.z * n, e.z * c + e.y * n); gDome = near * top * shut(); e *= mix(1., .0154 / max(length(e), .001), gDome * .9 * (1. - smoothstep(.22, .62, h - a))); gDome *= 1. - smoothstep(.40, 1.15, h - a); e -= e0; return vec3(e.x * s, e.yz);
}
/** all of it together. Below 1.53 he is body, and 3 cm higher, still under the chin, the head has its full pull: a long face moves the throat by a centimetre, and headFrame() must not find a step there */
vec3 headWarp(vec3 p, float r) {
  if (p.y < 1.53 || r > .5) return vec3(0.); vec3 q = p - HO, o = jaw(q, hangs(q));
  o += build(q) + mimic(q) + lids(q); vec3 c = EYE * vec3(q.x < 0. ? -1. : 1., 1., 1.), e = q + o - c; float was = length(q - c), l = length(e);         // no brow sinks into an eye
  return (was < .030 && q.z > EYE.z ? o + e * (max(l, min(was, .0152)) / max(l, .001) - 1.) : o) * smoothstep(1.53, 1.56, p.y);
}
/**
 * the surface follows the pull, and so do its light and the baked relief: n and t come back turned. That takes the warp three times, here and a step along t and b, and
 * the D3D11 compiler would write all of its sums down three times. So a loop asks for it, and begins at r: that is 0 on every head, but only we know it, so it cannot be unrolled
 */
void headFrame(vec3 p, float r, inout vec3 n, inout vec3 t) {
  gDome = 0.; gWarp = vec3(0.); if (p.y < 1.53 || r > .5) return; n = normalize(n); if (!(dot(t, t) > .5)) t = cross(n, abs(n.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.)); t = normalize(t - n * dot(t, n));
  const float E = .0009; vec3 b = cross(n, t), u = vec3(0.), v = vec3(0.); float dome = 0.;
  for (int i = int(r); i < 3; i++) { vec3 d = i < 1 ? vec3(0.) : (i < 2 ? t : b) * E, w = headWarp(p + d, r); if (i < 1) { gWarp = w; dome = gDome; } else if (i < 2) u = d + w - gWarp; else v = d + w - gWarp; }
  vec3 out1 = p + gWarp - HO; out1.x = abs(out1.x); out1 = normalize(out1 - EYE); if (p.x < 0.) out1.x = -out1.x; n = normalize(mix(normalize(cross(u, v)), out1, dome * .85)); t = normalize(u - n * dot(u, n));
}
`;
/** after <beginnormal_vertex> */
const VERT_NORMAL = /* glsl */ `
vRestT = tangent; headFrame(position, region.x, objectNormal, objectTangent);`;

/** open lips show teeth: the upper row comes down a little and fills the corners, the lower one looks over its lip */
const VERT_TEETH = /* glsl */ `
vec3 toothWarp(vec3 p) {
  vec3 q = p - HO; float low = step(q.y, -.0765); return jaw(q, low) + vec3(q.x * (.15 * max(uMouth.z, 0.) + .05 * max(uMouth.y, 0.) + .08 * max(uBuild[2].w, 0.)) * (1. - low), stretch(q) + mix(-.0017 * smoothstep(0., .25, uMouth.x + uMouth.w), .0044 * smoothstep(.10, .42, uMouth.x), low), 0.);
}
`;
const VERT_NORMAL_EYES = /* glsl */ `
vRestT = vec4(normalize(cross(vec3(.0001, 1., 0.), normal.xyz)), 1.); objectTangent = vRestT.xyz;
if (region.x > 6.5) gWarp = toothWarp(position);
else { float s = position.x < 0. ? -1. : 1.; vec3 c = HO + EYE * vec3(s, 1., 1.); objectNormal = look(objectNormal, s); objectTangent = look(objectTangent, s); gWarp = look(position - c, s) * (1. - .13 * shut()) + c - position; }          // behind closed lids the ball steps back
`;

const FRAG_SHARED = /* glsl */ `
uniform vec3 uTone; float gSpec; vec3 gBump;                                      // strength of the highlight, slope of the small relief in the space of the resting head
/**
 * the almond between the open lids as the finished model has it: height of the upper and of the lower rim, u: outwards from the middle of the eye, 1 is 14.6 mm. It is sculpted by opening() in
 * art/body.py, but the upper rim comes out of the mesh a little higher than that, most of all towards the nose: here it lies up to .3 mm over the sculpt, and the lower one .13 mm under it. tools/headform.ts measures all of them
 */
vec2 opening(float u) { float v = u / .88, a = pow(max(1. - v * v, 0.), .55); return a * vec2(.0042 * (1. - .18 * v), -.00463 * (1. + .14 * v)) + .0013 * u; }
`;
const FRAG = /* glsl */ `
uniform vec4 uBrowCut, uBeardCut, uMark; uniform vec3 uLip;                       // arch, slope, weight, slit | bare cheeks, bare lip, bare chin, length | freckles, mole x and y, how thin the brows end
uniform vec2 uRoots;                                                              // does a shell of hair cover his temples, height of its line on the forehead
float gSoft;                                                                     // how much of the baked relief to forget
/** folds that come and go with the face: height in metres */
float folds(vec3 f) {
  float ax = abs(f.x), z = smoothstep(.040, .060, f.z), up = max(uMouth.y, 0.), raise = max(max(uBrows.x, uBrows.y), 0.), h = 0.;
  float w = f.y + .0040 * cos(f.x * 62.); h -= .00030 * raise * exp(-sq((f.y - .043) / .014)) * exp(-sq(ax / .044)) * pow(.5 + .5 * cos(w * 740.), 4.);                                                        // forehead
  h -= .00055 * uBrows.z * exp(-sq((ax - .0052 - .10 * (f.y - .018)) / .0016) - sq((f.y - .0195) / .0085)) * z;                                                                                                // between the brows
  vec2 a = vec2(.0200, -.0440), b = vec2(.0335, -.0690) + vec2(.0050, .0030) * up, d = vec2(ax, f.y) - a; float t = clamp(dot(d, b - a) / dot(b - a, b - a), 0., 1.); h -= (.00008 + .00078 * max(up, uMouth.w)) * exp(-sq(length(d - (b - a) * t) / .0036)) * z * (1. - .60 * t);       // from the nose to the corner of the mouth
  h += (.0021 * up * exp(-sq((ax - .0405) / .0135) - sq((f.y + .0300) / .0115)) + .00058 * uMood.w * exp(-sq((ax - .0310) / .0120) - sq((f.y + .0100 - .12 * abs(ax - .0310)) / .0030))) * z;       // the apple of the cheek, and the roll it pushes up under the eye: this is where a smile is true
  float s = uMood.w * smoothstep(.0455, .0500, ax) * (1. - smoothstep(.0560, .0640, ax)) * exp(-sq((f.y + .001) / .0095)); h -= .00022 * s * pow(.5 + .5 * cos(atan(f.y + .001, ax - .036) * 17.), 3.);      // laughter around the eyes
  h -= .00016 * uMouth.w * exp(-sq((ax - .0085) / .0042) - sq((f.y - .0010) / .0065)) * pow(.5 + .5 * cos(f.y * 1250. + ax * 420.), 2.) * z;                                                                             // bridge of the nose
  return h;
}
/** metres behind the line where the shells of hair leave the skin: forehead (steep, for his mask has single hairs there), temple, then the foot of the sideburn or, from the ear on, the neck. Down there it gets shorter bit by bit, and a sideburn reaches into a full beard */
float hairline(vec3 f, float beard) {
  float ax = abs(f.x), brow = 2. * (f.y - uRoots.y - .008 * exp(-sq((ax - .048) / .014))), temple = .0205 + .08 * f.y + 4.5 * f.y * f.y - f.z;
  float foot = f.y + mix(.002, .026, smoothstep(.3, .6, beard) * (1. - uBeardCut.x)), neck = f.y + .044 - .084 * smoothstep(-.052, -.022, f.z);
  return min(max(brow, temple), .48 * mix(neck, foot, smoothstep(.003, .008, f.z)));
}
/** everything the skin of the head carries. px: metres per pixel, mk: occlusion, brows and lashes, lips; m2: beard, scalp */
void headSkin(vec3 p, vec3 f, float px, vec4 mk, vec2 m2, vec3 hair, float beard, float fade, float wet, inout vec3 col) {
  vec3 whose = uBuild[3].xyz * 9.;          // no two men have their blotches, patches and bays in the same places
  float ax = abs(f.x), blood = uMood.x, near = 1. - smoothstep(.0009, .0030, px), clear = 1. - smoothstep(.0040, .0120, px), n1 = vn(p * 60. + whose), n2 = vn(p * 210. + 5. + whose), dark = 1. - smoothstep(.05, .32, col.g);
  gAO = mix(gAO, 1., .55 * smoothstep(.25, .85, gAO) * smoothstep(0., .030, f.z));          // the lamps outside are wide: a shallow hollow in a face is hardly darker than the rest of it, only a real crease is
  // ---- colour of the living: red where the blood is close, yellow over the bone, a little violet around the eyes
  float red = .95 * ball(f, vec3(.041, -.030, .066), vec3(.022, .017, .034)) + 1.0 * ball(f, vec3(0., -.037, .103), vec3(.0155, .0110, .0170)) + .45 * ball(f, vec3(0., -.104, .078), vec3(.018, .012, .020)) + .9 * smoothstep(.074, .084, ax);
  col *= uTone * (.955 + .09 * n1); col = mix(vec3(dot(col, vec3(.3, .6, .1))), col, .91); col = mix(col, col * mix(vec3(1.13, .80, .74), vec3(1.16, .98, .94), dark * near), clamp(red * (.42 + .75 * blood + .16 * max(uMouth.y, 0.)) * (.76 + .48 * n1) + .30 * blood, 0., 1.) * .72); col = mix(col, col * vec3(1.02, 1.02, .92), .7 * smoothstep(.028, .050, f.y));
  float pit = ball(f, vec3(.0300, .0010, .0760), vec3(.0205, .0125, .0300)); col *= mix(vec3(1.), vec3(.89, .82, .81), pit * .45) * mix(vec3(1.), vec3(.94, .90, .91), ball(f, vec3(.0265, -.0125, .0800), vec3(.0120, .0042, .0200)) * .50);
  if (near > 0.) {          // skin is blotched, a doll's is not. Freckles and a mole lie in it, not on it: pale, warm and without an edge
    col *= 1. + (n2 - .5) * vec3(.042, .078, .086) * near;
    vec2 cell = floor(f.xy * 390.), at = fract(f.xy * 390.) - .5 - .28 * vec2(h31(vec3(cell, 1.)) * 2. - 1., h31(vec3(cell, 2.)) * 2. - 1.); float dot1 = h31(vec3(cell, 3.)), spots = uMark.x * smoothstep(.14 + .26 * dot1, .0, length(at)) * step(.45, dot1) * ball(f, vec3(.024, -.017, .084), vec3(.026, .015, .032)) * near; col *= mix(vec3(1.), vec3(.80, .64, .52), spots); col = mix(col, col * vec3(.50, .36, .30), smoothstep(.0014, .0004, length(f.xy - uMark.yz)) * step(.02, f.z) * near);
  }
  // ---- lips
  float crease = .5; if (px < .0030) crease = vn(mk.b > .04 ? vec3(f.x * 1150., f.y * 130., 2.) : vec3(atan(p.x, p.z + .032) * 210., p.y * 95., 3.));       // on the lips their creases, everywhere else the hair that runs down from the crown
  float lip = smoothstep(.12, .88, mk.b), mid = -.0702 - .0021 * clamp((f.z + .004) / .092, 0., 1.2), slit = .0034 + px * .6, inn = exp(-sq((f.y - mid) / slit)) * (.0034 / slit) * step(.060, f.z) * (1. - smoothstep(.022, .027, ax));
  col = mix(col, col * uLip * mix(.90, 1.10, smoothstep(-.0690, -.0745, f.y)) * (1. + (crease - .5) * .16 * near), lip * .85); col = mix(col, col * vec3(.70, .46, .46), inn * lip * .70);
  // ---- brows: single hairs, up at the nose, then outwards. Whatever is thinner than a pixel gets wider and paler, so it cannot flicker
  float from = .0112 + .0021 * uBuild[2].y, t = clamp((ax - from) / (.0530 - from), -.12, 1.16), by = .0158 - .0009 * uBuild[1].y + .0074 * sin(clamp(t * 1.12, 0., 1.3) * 1.9) - .0075 * pow(max(t, 0.), 3.2) + uBrowCut.x * .0031 * sin(3.1416 * clamp(t, 0., 1.)) + uBrowCut.y * .0042 * (t - .45);          // a heavy ridge carries them low; however far apart they begin, all end at the temple
  float th = .0046 * uBrowCut.z * (1. - (.58 + .17 * uMark.w) * pow(max(t, 0.), 1.7)), wide = th + px * .6, v = (f.y - by) / wide, hairs = .5; if (px < .0013) hairs = mix(.5, vn(vec3((ax - (f.y - by) * mix(.20, 2.5, smoothstep(-.05, .85, t))) * 980., f.y * 240., 7.)), 1. - smoothstep(.0004, .0013, px));
  float brow = smoothstep(1.25, .30, abs(v) + (hairs - .5) * 1.15) * smoothstep(-.10, .10, t + (hairs - .5) * .12) * smoothstep(1.12, .80, t) * step(.03, f.z) * (th / wide); brow *= 1. - uBrowCut.w * smoothstep(.0011, .0006, abs(ax - .0425 + (f.y - by) * .35)) * step(0., f.x);
  col = mix(col, hair * .60 + col * .04, brow * (.70 + .28 * hairs)); float lash = mk.g * step(abs(f.y), .0076) * step(.0160, ax) * step(ax, .0480); lash *= mix(.17, .82, step(0., f.y)) * (1. - smoothstep(.0380, .0435, ax));
  float u = (ax - EYE.x) / .0146, rim = f.y - opening(u).x; lash = max(lash, .74 * (1. - smoothstep(.0012, .0050, px)) * smoothstep(.0021, .0006, rim) * smoothstep(-.0032, -.0008, rim) * smoothstep(-.88, -.42, u) * smoothstep(.92, .70, u) * step(.05, f.z)); col = mix(col, vec3(.016, .009, .007), lash);       // lashes: a dark line along the upper lid
  gAO = mix(gAO, max(gAO, .82), shut() * ball(f, vec3(.0300, .0110, .0760), vec3(.0200, .0090, .0300)));                                                                                                // a closing lid unrolls the crease above it
  // ---- beard: a shadow, stubble or a coat of hair, and as he likes to wear it
  float str = .5, dots = .5; if (px < .0016) {          // locks of a beard and the single hairs in them. Stubble has no locks yet, only its dots
    dots = mix(.5, vn(vec3(p.x * 1500., p.y * 620., p.z * 1500.)), 1. - smoothstep(.0004, .0012, px));
    str = mix(.5, mix(dots, vn(vec3(p.x * 760., p.y * 210. + p.z * 120., p.z * 760.)), mix(.22, .62, smoothstep(.15, .55, beard))), 1. - smoothstep(.0005, .0016, px));
  }
  float rag = ((n2 - .5) * .0030 + (n1 - .5) * .0034) * clear + (str - .5) * .0090, cheek = smoothstep(-.0060, .0085, ax + rag - .0335 + .0120 * smoothstep(-.078, -.118, f.y) + .0050 * smoothstep(-.070, -.054, f.y)), lipz = smoothstep(-.0660, -.0600, f.y) * (1. - cheek), below = smoothstep(.040, .062, f.z) * smoothstep(.0340, .0260, ax) * smoothstep(-.0720, -.0780, f.y);
  float patch1 = smoothstep(-.0838, -.0925, f.y + rag * .5 + .0050 * exp(-sq((ax - .0125) / .0060)) - .0040 * exp(-sq(ax / .0050))), wear = mix(m2.r, patch1, below) * (1. - uBeardCut.x * cheek) * (1. - uBeardCut.y * lipz) * (1. - uBeardCut.z * below);
  float full = wear * beard * (1. + .9 * (1. - smoothstep(.55, .95, wear)) * (.5 - n2) * near);          // where it is thin it grows in patches
  float coat = clamp(full * .89 * (.48 + .62 * smoothstep(.04, .60, full)) + (str - .5) * full * (2.6 - 2. * full), 0., .95) * (1. - smoothstep(.25, .75, lip + (.5 - str) * .6));       // it ends hair by hair, a few hang over the lip. Even the thickest stays below the limit between its locks: one that is full everywhere is a dark plate
  col *= mix(vec3(1.), vec3(.86, .885, .92), wear * mix(.45, 1., smoothstep(.02, .20, beard)) * (1. - coat) * .72);          // a shaved jaw is cooler, too: what grows under the skin shows
  vec3 tress = hair * mix(vec3(.50), vec3(1.75, 1.50, 1.30), str * str + .35 * (dots - .5)) + vec3(.0125, .0080, .0050) * str * (.45 + 1.1 * n2);          // no two hairs have one colour: dark at the root, pale and warm where the light gets, and whole locks differ
  col = mix(col, tress + col * .06, coat);
  float fall = mix(.5, crease, 1. - smoothstep(.0005, .0018, px)) - .5, line = smoothstep(.12, .95, m2.g + fall * .85 * smoothstep(0., .25, m2.g) * (1. - .5 * smoothstep(.7, 1., m2.g))), scalp = line * fade * (.66 + .5 * str) * mix(.42, 1., smoothstep(-.020, .060, f.y));             // a fade: shorter towards the neck; and no line at the forehead, only fewer hairs
  scalp *= mix(1., smoothstep(-.060, -.036, f.y + fall * .016), step(f.z, 0.));             // nor one in the neck
  float in1 = hairline(f, beard) + ((n1 - .5) * .0070 + (n2 - .5) * .0045 * clear) * smoothstep(.004, .030, f.z), under = uRoots.x * (1. - smoothstep(.076, .079, ax) * smoothstep(.040, .034, f.y)), roots = under * smoothstep(-.0095, .0025, in1 + fall * .009 + (str - .5) * .005), dense = under * smoothstep(-.002, .005, in1);             // what a shell covers, ears left out: it ends in short hair of his own, never on bare skin, and nobody's line is drawn with a compass: tufts and bays of one or two centimetres
  scalp = clamp(max(scalp, roots * (.82 + .26 * str + .12 * dense)), 0., .95 + .035 * dense); col = mix(col, hair * (.7 - .25 * dense) + col * (.1 - .07 * dense), scalp);          // where it is dense no skin shines through: black hair has no brown rim
  gAO *=1. - .22 * under * smoothstep(-.011, .001, in1);
  // ---- gloss: a little oil on forehead and nose, dull cheeks, moist lips, no plastic anywhere. Sweat and rain begin where the oil is
  float oil = .55 * smoothstep(.030, .055, f.y) * (1. - smoothstep(.030, .058, ax)) + .75 * ball(f, vec3(0., -.018, .100), vec3(.0120, .0300, .0220)) + .30 * ball(f, vec3(.044, -.014, .066), vec3(.016, .011, .024)), furry = max(max(coat, scalp), brow), sweat = smoothstep(.40, .85, wet) * min(.40 + oil, 1.);
  gRough = mix(.64, .53, oil) - sweat * (.08 + .14 * n2) + (n1 - .5) * .08 + (n2 - .5) * .12 * near; gRough = mix(gRough, .50 - .06 * crease, lip); gRough = mix(gRough, .80, furry); gSpec = (mix(.56, .78, max(oil * .8, lip)) + .16 * sweat) * (1. + (n2 - .5) * .60 * near) * (1. - .62 * furry) * (1. - .5 * pit); gSkin = 1. - .75 * furry;          // a highlight on skin is broken, only one on plastic is whole
  float nook = clear * ball(f, vec3(.0236, -.0738, .0770), vec3(.0054, .0036, .0180)); gAO *= 1. - .12 * nook; gSpec *= 1. - .85 * nook; gRough = mix(gRough, .72, nook);                                              // the corners of the mouth lie in the shade
  float soft = (1. - lip) * step(0., f.z) * min(ball(f, vec3(.050, -.030, .060), vec3(.019, .020, .036)) + ball(f, vec3(.044, -.062, .062), vec3(.018, .024, .036)), 1.), broad = min(soft + .8 * (1. - lip) * ball(f, vec3(.053, -.056, .038), vec3(.026, .030, .036)), 1.); gSoft = mix(.14 * (1. - lip) * smoothstep(0., .030, f.z), .58, broad); gAO = mix(gAO, 1., .55 * broad);                             // a cheek is round down to the jaw: light forgets half of every ledge and pit the sculpt has there, and a trace of them everywhere else
  float ear = smoothstep(.0690, .0740, ax) * smoothstep(.012, .002, f.z) * smoothstep(-.056, -.044, f.y) * smoothstep(.034, .026, f.y); gSoft = max(gSoft, .40 * ear); gAO = mix(gAO, 1., .35 * ear);          // light shines through an ear: its folds are soft, and none of them is black
  float canthus = clear * step(.050, f.z) * exp(-sq((abs(ax - EYE.x) - .0146) / .0030) - sq((f.y - .0010) / .0034)); gAO *= 1. - .18 * canthus; gSpec *= 1. - .9 * canthus; col *= mix(vec3(1.), vec3(.86, .72, .68), canthus);          // the corners of the eyes lie in the shade like those of the mouth
  // ---- relief: pores, hairs, folds
  if (px < .0030) {
    float e = max(.0004, px * .6), k1 = (1. - smoothstep(.0004, .0011, px)) * (1. - lip) * (1. - furry), k2 = near * .8 * (1. - lip), h = folds(f); vec3 g = vec3(folds(f + vec3(e, 0., 0.)), folds(f + vec3(0., e, 0.)), folds(f + vec3(0., 0., e))) - h; gBump = g / e * near;
    float groove = near * clamp(h * -1100., 0., 1.); gAO *= 1. - .40 * groove; col *= mix(vec3(1.), vec3(.82, .70, .66), groove);          // soft light has no shadows: what makes a frown readable in it is that little light gets into a fold
    float a = vn(p * 820.), b = vn(p * 330. + 3.), bead = k1 * sweat * smoothstep(.55, .75, a); gRough = mix(gRough, .24, .6 * bead); gBump += k1 * (.17 + .15 * sweat) * (vec3(vn(p * 820. + vec3(.5, 0., 0.)), vn(p * 820. + vec3(0., .5, 0.)), vn(p * 820. + vec3(0., 0., .5))) - a) + k2 * .060 * (vec3(vn(p * 330. + vec3(3.5, 3., 3.)), vn(p * 330. + vec3(3., 3.5, 3.)), vn(p * 330. + vec3(3., 3., 3.5))) - b);
    gBump += vec3((crease - .5) * .20 * lip, 0., 0.) * near + vec3(str - .5, (dots - .5) * .4, str - .5) * coat + vec3(hairs - .5, (hairs - .5) * .5, 0.) * brow * .6;
  }
  gBump -= .75 * soft * normalize(vec3((f.x < 0. ? -1. : 1.) * sq(ax / .046), (f.y + .020) * 6., 1.));
  // ---- inside of the mouth: gums, a tongue, and only then the dark
  vec3 c = (f - vec3(0., -.0722, .054)) / vec3(.0262, .0148, .0295); float hollow = smoothstep(1.16, .98, length(c)), deep = smoothstep(.074, .030, f.z), back = c.y + .10 + .95 * sq(c.x), tongue = smoothstep(.07, -.07, back) * smoothstep(.86, .66, abs(c.x));
  vec3 flesh = mix(vec3(.36, .105, .095), vec3(.56, .185, .175) * (.86 + .28 * n2), tongue) * mix(1., mix(.09, .66, tongue), deep) * mix(.30, 1., smoothstep(.04, .30, uMouth.x));
  flesh *= mix(1., .60, dark) * mix(1., .45, smoothstep(.55, .98, abs(c.x))) + tongue * (.34 * exp(-sq((back + .16) / .13)) - .30 * exp(-sq(c.x / .07)) - .42 * smoothstep(-.25, -.62, back));       // its back is round and wet, with a furrow, and sinks behind the lower teeth
  col = mix(col, flesh, hollow); gAO = mix(gAO, mix(.80, mix(.30, .62, tongue), deep), hollow); gSkin *= 1. - .3 * hollow; gRough = mix(gRough, .34, hollow); gSpec = mix(gSpec, mix(.5 * (1. - deep), .40, tongue), hollow); gBump *= 1. - hollow;
}
`;
const FRAG_EYES = /* glsl */ `
uniform vec3 uIris; float gEye;                                                   // gEye: how much of the lamp beside the lens it mirrors
/** the teeth of one side along the unrolled arch: from, to, then how short an upper one is: at its middle, and how much more at its corners. A table that is read and no chain of ?:, so that the D3D11 compiler has no choice between constants to carry on into every sum behind it */
const vec4 TOOTH[4] = vec4[4](vec4(0., .366, 0., 0.), vec4(.366, .690, .075, 0.), vec4(.690, 1.020, .02, .10), vec4(1.020, 1.440, .02, .10));
/** two rows of single teeth: the arch is unrolled, every tooth is a little dome */
vec3 teeth(vec3 f, float px) {
  float top = step(-.0765, f.y), a = asin(clamp(abs(f.x) / mix(.0208, .0232, top), 0., 1.)), v = top > .5 ? (f.y + .0742) / .0142 : (-.0792 - f.y) / .0088; a *= mix(1.42, 1., top);
  vec4 s = TOOTH[int(step(.366, a) + step(.690, a) + step(1.020, a))]; float u = (a - s.x) / (s.y - s.x), rim = min(u, 1. - u), soft = clamp(px * 90., .05, .45), n = fract(sin((s.x + top) * 91.7) * 437.5);
  float q = abs(2. * u - 1.), end = .10 * q * q * q + (top < .5 ? .05 * n : s.z + s.w * q), bite = smoothstep(-.02 - px * 40., .03 + px * 40., v - end);       // no two end at the same height: between their tips it is dark
  float gap = mix(1., smoothstep(0., soft + .05, rim + .10 * v), .74 * (1. - .6 * smoothstep(.0006, .0020, px))), gum = smoothstep(.78, .90, v - .10 * (1. - q * q));
  float veil = top > .5 ? smoothstep(-.0005, .0052, -.0684 + .0038 * uMouth.w + .0012 * uMouth.x + .0009 * max(uMouth.y, 0.) - f.y) : .85 * smoothstep(.60, .05, v);       // the shade of the lip in front of them
  gBump = vec3((u - .5) * .9 * (f.x < 0. ? -1. : 1.), 0., 0.) * (1. - smoothstep(.0006, .0020, px)); gRough = mix(.27, .42, gum); gSpec = .75 * bite; gAO = 1.; gSkin = .35;
  vec3 ivory = vec3(.68, .620, .525) * (.92 + .12 * n) * mix(vec3(1.), vec3(.96, .91, .82), step(.690, a) * step(a, 1.020)) * mix(.84, 1., smoothstep(.02, .20, v - end)) * gap;
  return mix(vec3(.045, .014, .012), mix(ivory, vec3(.42, .150, .135), gum) * mix(.46, 1., veil), bite) * smoothstep(.034, .083, f.z) * mix(.30, 1., smoothstep(.0, .30, uMouth.x + .5 * uMouth.w + .4 * max(uMouth.z, 0.)));
}
/** A wet ball in the shade of its lids. V: towards the lens, in the space of the resting ball. The cornea bends that look, and iris and pupil lie flat behind it: seen from the side they move under the glass */
vec3 eyeball(vec3 f, float px, vec3 skin, vec3 V) {
  float s = f.x < 0. ? -1. : 1.; vec3 d = normalize(f - EYE * vec3(s, 1., 1.)), m = look(d, s); m.x *= s; float c = cos(uBuild[2].x * .11), n = sin(uBuild[2].x * .11); m.xy = vec2(m.x * c + m.y * n, m.y * c - m.x * n);
  float r = acos(clamp(d.z, -1., 1.)), z = .0125 * sqrt(max(1. - m.x * m.x, .02)); vec2 rims = opening(m.x * .856) / z;
  float h = atan(m.y, max(m.z, .001)), over = asin(clamp(rims.x, -1., 1.)) - uLids.x - h, under = h - asin(clamp(rims.y, -1., 1.)) - uLids.y, blur = .03 + px * 55.;
  float c1 = dot(V, d); vec3 in1 = d * (.75 * c1 - sqrt(1. - .5625 * (1. - c1 * c1))) - .75 * V; vec2 q = d.xy + in1.xy * max(d.z - .8916, 0.) / max(-in1.z, .25);          // .8916: the plane of the iris, as far out as its rim
  float l = min(length(q), 1.), ri = asin(l), fib = .5; vec2 ray = q / max(l, .001); if (px < .0030) fib = vn(vec3(ray * 7., ri * 9.)) * .6 + vn(vec3(ray * 19., ri * 5. + 8.)) * .4; vec3 iris = (uIris + vec3(.013, .009, .006)) * mix(.62, 1.55, fib) * mix(1.40, .64, smoothstep(-.32, .34, q.y)) + uIris * vec3(1.1, .75, .4) * smoothstep(.10, .0, abs(ri - .235)) * .55;
  iris *= mix(1., .26, smoothstep(.345, .475, ri)); vec3 white = mix(vec3(.62, .585, .560), vec3(.53, .36, .320), .55 * smoothstep(.55, 1.02, abs(m.x))) * (.95 + .10 * vn(d * 21.)); white = mix(white, vec3(.44, .20, .175), smoothstep(-.80, -.94, m.x));
  float out1 = smoothstep(.470 - blur, .470 + blur, r); vec3 col = mix(mix(iris, vec3(.004), smoothstep(.185 + blur, .185 - blur * .7, ri)), white, out1);
  float shade = mix(.30, 1., smoothstep(-.02, .30, over)) * mix(.65, 1., smoothstep(-.02, .15, under)) * mix(1., .64, smoothstep(.62, .98, abs(m.x))); gEye = shade; gSpec = shade; gRough = mix(.30, .17, smoothstep(.55, .42, r)); gRough = mix(gRough, .30, smoothstep(.0008, .0030, px)); gAO = mix(.45, 1., shade);
  float lid = max(smoothstep(.02, -.05, over), smoothstep(.02, -.05, under)); gEye *= 1. - lid; gRough = mix(gRough, .55, lid); gSkin = max(lid, .30 * out1);          // light creeps into the white too, and the lawn must not paint it green
  return mix(col * shade, skin * mix(vec3(.72, .57, .54), vec3(.17, .12, .11), smoothstep(.0, -.03, over)), lid);
}
`;
/**
 * What the photographer brings along, as a white wall that faces n sees it: a soft lamp above the lens and a reflector below it. The reflector hands back what comes from
 * behind the man, in its own colour, so a face against the sun is lit by that sun and nobody shines who has no light behind him. It fades out long before the match camera.
 * At night a scorer is followed from the grass, two to five metres of him in the picture, in front of stands as dark as he is. Only there (low: the lamps lead and the lens is not above 2.2 m) it
 * stays with him a little longer, and the masts behind him reach around forehead, temple, cheekbone and jaw: they part him from what is behind. By day, in play and around a single face all is as it was
 */
export const FILL = /* glsl */ `
uniform mat4 projectionMatrix; uniform float uFlood;
float gEdge;                                      // 0..1: how much of those masts he gets here. Skin, eyes and hair ask for it after fill()
vec3 fill(vec3 n, vec3 V) {
  float tall = 2. * vViewPosition.z / projectionMatrix[1][1];      // how many metres the picture is high where he stands: 0.6 around a face, more than 4.6 in play. No matter how many pixels it has
  float low = smoothstep(.70, .88, uFlood) * (1. - smoothstep(2.2, 2.3, cameraPosition.y)), near = 1. - smoothstep(mix(2.2, 3.6, low), 4.6, tall);      // the lens behind a free kick stands at 2.35
  vec3 back = vec3(0.), edge = vec3(0.), b = vec3(0.); float roof = sunlight((vec4(-vViewPosition, 0.) * viewMatrix).xyz + cameraPosition); gEdge = low * near * smoothstep(1.8, 2.6, tall);
  #if NUM_DIR_LIGHTS > 0
  #pragma unroll_loop_start
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) { b = directionalLights[i].color * max(-dot(V, directionalLights[i].direction), 0.) * (UNROLLED_LOOP_INDEX == 0 ? roof : 1.); back += b; edge += b * max(.8 * dot(n, directionalLights[i].direction) + .2, 0.); }
  #pragma unroll_loop_end
  #endif
  return near * (vec3(1.02, .98, .92) * (.165 * max((dot(n, normalize(vec3(-.42, .46, .78))) + .30) / 1.30, 0.) + .05 * max(dot(n, V), 0.)) + vec3(.135, .125, .112) * mix(back, vec3(dot(back, vec3(.33))), .4) * max((dot(n, normalize(vec3(.50, -.04, .86))) + .12) / 1.12, 0.)) + .12 * gEdge * edge;
}
`;
/** after <lights_physical_pars_fragment>: light creeps a little way into skin, red furthest, and around the edge of the shadow */
const FRAG_LIGHT = FILL + /* glsl */ `
void RE_Direct_Flesh(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); if (gSkin < .01) return;
  float d = dot(geometryNormal, directLight.direction); const vec3 w = vec3(.48, .24, .15); reflectedLight.directDiffuse += gSkin * .9 * directLight.color * (max((d + w) / ((1. + w) * (1. + w)), 0.) - max(d, 0.)) * BRDF_Lambert(material.diffuseColor);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Flesh
`;
/**
 * before <opaque_fragment>: that light on skin, more of it on dark skin as every portrait of it needs, with the broad sheen that gives a face its form and, where the masts reach around him (gEdge), a trace of it along
 * his outline. In close-ups (close: 0..1) the lamp is a small light in the eyes, and it reaches the white around the iris too. From further away an eye is a few pixels: a wide pale one, or it would flicker
 */
const lamp = (glint = '') => /* glsl */ `
{ vec3 V = normalize(vViewPosition), L = normalize(vec3(-.42, .46, .78)), soft = fill(normal, V); float sheen = pow(max(dot(normal, normalize(L + V)), 0.), 20.) + gEdge * fr;
  outgoingLight += gSkin * gAO * soft * (2. - smoothstep(.02, .26, uSkin.g)) * (diffuseColor.rgb + .08 * gSpec * sheen);${glint} }`;
const GLINT = /* glsl */ `
  float g = dot(reflect(-V, normal), L); outgoingLight += gEye * (1. - gSkin) * soft * diffuseColor.rgb + close * gEye * vec3(1.7, 1.75, 1.85) * (smoothstep(.975, .989, g) + .06 * smoothstep(.94, .985,dot(reflect(-V, normal), normalize(vec3(.46, -.34, .82)))))
    + gEdge * (1. - close) * gEye * vec3(.12, .124, .13) * smoothstep(.80, .98, g);`;
export const HEAD = { VERT: SHARED + VERT_BONE + VERT, VERT_NORMAL, FRAG: SHARED + FRAG_SHARED + FRAG, FRAG_LIGHT, FRAG_LAMP: lamp() };
export const EYES = { VERT: SHARED + VERT_BONE + VERT_TEETH, VERT_NORMAL: VERT_NORMAL_EYES, FRAG: SHARED + FRAG_SHARED + FRAG_EYES, FRAG_LIGHT, FRAG_LAMP: lamp(GLINT) };

const V4 = (a: number[]) => new THREE.Vector4(a[0], a[1], a[2], a[3]);
/** four muscles at rest. THREE.Vector4() alone begins with w = 1: teeth bared and eyes turned up until somebody gives him an expression */
const rest = () => ({ value: V4([0, 0, 0, 0]) });
/** browns first: pale eyes are rare, and only found in pale faces */
const IRIS = ['#38220f', '#4d2f16', '#5e3b1c', '#2c1a0d', '#6b4d22', '#5c5a34', '#55665f', '#4e6677'];
/** heads come in families: jaw, chin, nose, cheeks, width of the chin, ridge, lips, length, tilt, distance of the brows, nose width, mouth, cheekbones, bridge, ears, corners of the mouth, tip of the nose, hump, bow of the lips, fold below them */
const KIN = [
  [0.9, 0.3, -0.1, 0.1, 0.9, 0.6, -0.2, -0.2, -0.3, 0.2, 0.3, 0.4, 0.2, -0.1, 0.1, 0.4, -0.2, 0.5, -0.4, 0.6], [-0.7, 0.5, 0.6, -0.6, -0.5, 0.2, -0.3, 0.9, 0.2, -0.3, -0.5, -0.2, 0.1, 0.9, 0.3, -0.2, -0.7, 0.9, 0.2, -0.3], [0.1, -0.6, -0.5, 1.0, 0.1, -0.5, 0.4, -0.8, 0.1, 0.4, 0.5, 0, -0.4, -0.5, 0.2, 0.1, 0.8, -0.8, 0.7, 0.2],
  [-0.4, -0.1, 0, -0.3, -0.9, -0.1, 0.2, 0, 0.9, 0.3, -0.2, -0.1, 1.0, 0, -0.5, 0.3, 0.4, -0.3, 0.9, -0.7], [0.5, 0.8, 0.4, -0.1, 0.3, 0.9, -0.6, 0.4, -0.7, -0.1, 0.1, 0.3, 0.4, 0.6, 0.5, -0.3, 0.6, 0.2, -0.9, 0.9], [-0.1, -0.3, 0.1, 0.4, -0.2, -0.3, 1.0, -0.3, 0.4, 0.5, 1.0, 0.7, 0.3, -0.7, -0.3, 0, 0.1, -0.9, 0.3, -0.5], [0.3, -0.7, 0.8, 0.2, 0.5, 0.3, -0.5, -0.5, -0.9, -0.5, 0.2, -0.6, -0.1, 0.3, 0.8, 0.5, -0.4, 0.7, -0.6, 0.1],
];
/** -1..1, always the same numbers for the same man */
const dice = (f: Traits['face']) => (n: number) => { if (!f) return 0; const x = Math.sin(f[0] * 91.7 + f[1] * 57.3 + f[2] * 23.9 + f[3] * 71.1 + n * 12.9898) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
/** width, height and depth of his skull, hair and all */
export function skull(k: Traits): [number, number, number] { const o = dice(k.face), w = o(40), h = o(41); return [1.05 + w * 0.042, 1.05 + h * 0.032 - w * 0.012, 1.05 + o(42) * 0.03]; }
/** a face nobody else has */
export function persona(k: Traits): Record<string, THREE.IUniform> {
  const f = k.face, own = dice(f), one = (n: number) => own(n) * 0.5 + 0.5;
  const kin = KIN[Math.floor(one(1) * 0.9999 * KIN.length)], b = kin.map((v, i) => (f ? Math.max(-1.4, Math.min(1.4, v * 0.95 + (i < 4 ? f[i] : own(20 + i)) * 0.6)) : 0)), dark = k.skin > 2, c = (s: string) => ({ value: new THREE.Color(s) }), warm = own(2) * 0.045, light = 1 + own(3) * 0.05;
  const pale = k.skin < 2 && one(4) > 0.62, slit = one(5) > 0.86 ? 1 : 0, full = k.beard > 0.5, cut = Math.floor(one(6) * 4);
  return {
    uBuild: { value: [0, 4, 8, 12, 16].map((i) => V4(b.slice(i, i + 4))) }, uIris: c(IRIS[pale ? 4 + Math.floor(one(7) * 3.999) : dark ? [3, 0, 3][Math.floor(one(7) * 2.999)] : Math.floor(one(7) * 3.999)]),
    uBrowCut: { value: V4([own(8), own(9), 1.01 + own(10) * 0.28, slit]) }, uBeardCut: { value: V4(full ? [[0, 0, 0, 1], [0.92, 0, 0, 1], [0.35, 0, 0, 1], [0.75, 0.55, 0, 1]][cut] : [0, 0, 0, 1]) }, uMark: { value: V4([k.skin < 2 ? Math.max(0, own(11)) : 0, one(15) < 0.35 ? (0.034 + one(12) * 0.014) * (own(13) < 0 ? -1 : 1) : 9, -0.028 - one(14) * 0.045, own(16)]) },
    uRoots: { value: new THREE.Vector2(k.hair && k.hair !== 'mohawk' ? 1 : 0, k.hair === 'afro' ? 0.076 : 0.068) },
    uLip: { value: new THREE.Color().setRGB(...(dark ? [0.88, 0.70, 0.68] : [0.93, 0.67, 0.64]) as [number, number, number]) }, uTone: { value: new THREE.Color().setRGB(light * (1 + warm), light, light * (1 - warm)) },
    uMouth: rest(), uBrows: rest(), uLids: rest(), uMood: rest(),
  };
}
