import * as THREE from 'three';
import { loadImage, loadPack, packGeometry, type Pack } from '../core/assets.ts';
import DATA from './stadium-data.json';
import SMALL from './compact-data.json';
import { airU, ROOF, SKY, skyU, STANDS } from './daylight.ts';
import type { Ground } from './grounds.ts';
import { LASTLIGHT, LastLight } from './lastlight.ts';
import { F } from '../game/field.ts';

export const SD = DATA as { A: number; B: number; R: number; low: number[][]; upp: number[][]; lamps: number[][]; vom: number[][] };
/** The compact ground (grounds.ts), read by art/build_compact.py as well. It has the front wall, the first `low` - 1 rows and the doorways of the big one; what follows here stands behind them. `out` and `front`, `back` = metres behind the first row, `upp` = its steep rows, the same way and up */
export const CD = SMALL as { low: number; front: number; upp: number[][]; back: number; bay: number; column: { out: number; row: number; clear: number; side: number; end: number }; aisle: number; roof: { front: number; back: number; top: number }; lamps: { out: number; y: number; size: number; side: number[]; end: number[] }; masts: { x: number; z: number; y: number[]; size: number }; screens: { x: number; y: number; z: number; size: number; tilt: number } };

/** Where the front of the far stand is open for the two dugouts (bench.ts), in metres: how far left and right of the halfway line their middle is, and half their width, so that each fits between two painted sheets; the wall they are let into and their own back wall, from the middle of the pitch; the floor; the seats and the edge of the roof, behind the front. The roof rises just under the line at which perimeter.ts sends a ball back that comes down on the stand */
export const BAY = { x: 8.5, half: 3.72, front: SD.B - 0.9, back: SD.B + 2.3, floor: 0.06, seat: 2.67, eaves: 1.72, roof: (out: number) => 1.42 + 0.46 * out };
/** is (x, z) in one of them, or nearer to it than `room`? */
export const inBay = (x: number, z: number, room = 0) => -z > BAY.front - room && -z < BAY.back + room && Math.abs(Math.abs(x) - BAY.x) < BAY.half + room;

/** the near stand, the one the match camera sits in, begins at this z */
export const FRONT = 40.2;
/** What a lens in the near stand has in front of it makes way, and nothing else does: inWay(p) = the line of sight through p comes out of that stand at z = FRONT in the open air, over the lower rows and under the roof. Behind whatever is left out there is always more of the ground, never a hole. The deeper the lens goes into the stand the more it is, beginning with nothing: so nothing jumps on its way in or out, and a lens on the pitch has all the stands around it. In the compact ground the stand begins nearer to the pitch and ends lower: there it is all below the roof, with the roof. Needs uShade */
export const IN_WAY = /* glsl */ `
uniform float uNearCut;
bool inWay(vec3 p){
  vec3 c = cameraPosition; if (uNearCut < .5 || p.z <= ${FRONT.toFixed(2)} || p.z >= c.z) return false; bool small = uShade[1].z > .5;
  vec3 q = c + (p - c) * ((c.z - ${FRONT.toFixed(2)}) / (c.z - p.z)); float d = length(vec2(max(abs(q.x) - ${(SD.A - SD.R).toFixed(2)}, 0.), ${(FRONT - SD.B + SD.R).toFixed(2)})) - ${SD.R.toFixed(2)};
  return d < (small ? ${CD.front.toFixed(2)} : ${SD.upp[0][0].toFixed(2)}) && q.y > ${SD.low[0][1].toFixed(2)} + ${((SD.low[1][1] - SD.low[0][1]) / SD.low[1][0]).toFixed(4)} * d && q.y < (small ? ${(CD.roof.top + 0.6).toFixed(2)} : ${ROOF.Y.toFixed(2)});
}`;

/** point + outward normal on the bowl outline pushed out by d, s = arc length. returns total length when s is omitted */
export function ringLength(d: number) { const a = SD.A - SD.R, b = SD.B - SD.R; return 4 * (a + b) + 2 * Math.PI * (SD.R + d); }
export function ringPoint(d: number, s: number, o: { x: number; z: number; nx: number; nz: number }) {
  const cx = SD.A - SD.R, cz = SD.B - SD.R, r = SD.R + d, q = (Math.PI / 2) * r;
  const L = ringLength(d); s = ((s % L) + L) % L;
  const S: [number, () => void][] = [
    [2 * cz, () => { o.x = cx + r; o.z = -cz + s; o.nx = 1; o.nz = 0; }], [q, () => arc(cx, cz, 0)],
    [2 * cx, () => { o.x = cx - s; o.z = cz + r; o.nx = 0; o.nz = 1; }], [q, () => arc(-cx, cz, 1)],
    [2 * cz, () => { o.x = -cx - r; o.z = cz - s; o.nx = -1; o.nz = 0; }], [q, () => arc(-cx, -cz, 2)],
    [2 * cx, () => { o.x = -cx + s; o.z = -cz - r; o.nx = 0; o.nz = -1; }], [q, () => arc(cx, -cz, 3)],
  ];
  const arc = (x: number, z: number, k: number) => { const a = (k + s / q) * (Math.PI / 2); o.nx = Math.cos(a); o.nz = Math.sin(a); o.x = x + o.nx * r; o.z = z + o.nz * r; };
  for (const [l, f] of S) { if (s < l) { f(); return o; } s -= l; }
  return o;
}
/** The same for a stand of the compact ground, which is straight: side 0..3 = +x, +z, -x, -z, t = metres along it from its middle, the way ringPoint() goes round, e = metres behind the first row */
export function standPoint(side: number, t: number, e: number, o: { x: number; z: number; nx: number; nz: number }) {
  o.nx = [1, 0, -1, 0][side]; o.nz = [0, 1, 0, -1][side]; o.x = o.nx * (SD.A + e) - o.nz * t; o.z = o.nz * (SD.B + e) + o.nx * t; return o;
}
/** how far such a stand reaches to either side of its middle, e behind the first row: there the house in the corner begins */
export const standHalf = (side: number, e: number) => (side % 2 ? SD.A : SD.B) - SD.R + (SD.R + e) * Math.tan(Math.PI / 8);

// ------------------------------------------------------------------ the compact ground: what it is made of
/** Its parts are drawn by the materials of the big one, so no program and no draw call is added. art/build_compact.py has written beside every face what it is: the whole number in uv.y; the rest of it = how far across the face, uv.x = metres along it. Every pattern fades into its own mean where it gets finer than a pixel */
const COMPACT = /* glsl */ `
      bool compact(){ return uShade[1].z > .5; }
      float joint(float x, float f, float w){ f = max(f, .001); vec2 e = x + vec2(-.5, .5) * f, s = floor(e) * w + min(fract(e), vec2(w)); return (s.y - s.x) / f; }      // the share of a pixel, f wide, that is a line: one takes up the first w of every whole step of x
      vec3 brick(vec2 p, vec2 f){
        vec2 s = vec2(.24, .08), q = p / s; f /= s; float row = floor(q.y), x = q.x + fract(row * .5), tone = (h(vec2(floor(x), row)) - .5) * smoothstep(1., .3, max(f.x, f.y));
        return mix(vec3(.25, .105, .062) * (.84 + .34 * n2(p * .42) + .55 * tone), vec3(.25, .225, .19), .8 * max(joint(x, f.x, .05), joint(q.y, f.y, .14)));
      }
      vec3 masonry(){
        float k = floor(vUv.y), w = (vUv.y - k - .02) / .96, fx = fwidth(vUv.x), fw = max(fwidth(w), .001), fy = max(fwidth(vW.y), .001), n = .8 + .4 * n2(vW.xz * 1.7 + vW.y); vec3 c, glow = vec3(0.);
        if (k < .5) c = vec3(.26, .265, .275) * n * (vW.y < 1.5 || abs(vW.y - ${SMALL.wall[0].toFixed(2)}) < .05 ? .85 : mix(.36, .48, step(.6, vN.y)));      // steps, darker where people stand; walkway
        else if (k < 1.5) c = brick(vec2(vUv.x, vW.y), vec2(fx, fy));
        else if (k < 2.5) c = vec3(.42, .39, .33) * (.6 + .4 * n);
        else if (k < 3.5) { float pane = smoothstep(18.3 - fy, 18.3 + fy, vW.y) * smoothstep(19.1 + fy, 19.1 - fy, vW.y); c = mix(vec3(.045, .12, .085) * (1. - .4 * joint(vUv.x / .45, fx / .45, .16)), vec3(.38, .42, .40), pane); glow = uAmb * .4 * pane; }      // sheets, under the roof a strip that lets the day in
        else if (k < 4.5) c = mix(uTeam * (vW.y > 5.2 && fract(floor(vUv.x / ${CD.bay.toFixed(2)} + .5) * .5) > .25 ? .27 : .36) + .008, vec3(.012), .9 * joint(vUv.x / .56 + .06, fx / .56, .12)) * (.7 + .3 * n);      // seats in the colour of the club, every other block between two aisles a little deeper
        else c = mix(vec3(.27, .275, .27) * n, vec3(.55, .40, .05), smoothstep(.5 - fw, .5 + fw, w) * smoothstep(.62 + fw, .62 - fw, w) * min(1., .12 / fw));       // the edge of every stair is painted
        return c * (vL * .8 * uPow * uFlood + vec3(.012, .016, .030) + daylight(vW, normalize(vN))) + glow;
      }
      vec3 roofing(){
        float k = floor(vUv.y), w = (vUv.y - k - .02) / .96, fx = fwidth(vUv.x), fw = max(fwidth(w), .001), fy = fwidth(vW.y), row = floor(vW.y / .14); vec3 n = normalize(vN), c = vec3(.50, .51, .49), day = uAmb * (.66 + .34 * n.y) + uSun * max(dot(n, uShade[0]), 0.) * (k > .5 && k < 1.5 ? 1. : sunlight(vW + n * .5));
        if (k < .5) { float pane = joint(vUv.x / ${(CD.bay / 2).toFixed(2)} - .4, fx / ${(CD.bay / 2).toFixed(2)}, .2); c = mix(vec3(.40, .43, .40) * (1. - .22 * joint(vUv.x / .8, fx / .8, .5)), vec3(.20, .23, .24), pane); day = uAmb * mix(.32, 1.7, pane); }      // from below: pale sheets, and between two trusses a clear one
        else if (k < 1.5) c = vec3(.055, .095, .075) * (1. - .35 * joint(vUv.x / .6, fx / .6, .1));
        else if (k < 2.5) c = mix(uTeam * .42 + .008, vec3(.52), 1. - smoothstep(.07 - fw, .07 + fw, min(w, 1. - w)));      // the board along the front edge
        else if (k < 3.5) c = vec3(.085, .09, .10) * (.75 + .5 * n2(vW.xz * .8)) * (1. - .4 * joint(vUv.x / .3 + fract(row * .5), fx / .3, .08)) * (1. - .3 * joint(vW.y / .14, fy / .14, .2));
        return c * (vL * 1.6 * uFlood + .035 + day) * uPow;
      }`;

// ------------------------------------------------------------------ LED content
/** the sponsors in their order: the drawing in public/assets/sponsors, 700 x 150 on the ground below, and the name that stands there should it not arrive */
const ADS: [string, string][] = [['volosoft', 'VOLOSOFT'], ['abp', 'ABP'], ['abp_ai_agent', 'ABP AI AGENT'], ['aspnetzero', 'ASP.NET ZERO'], ['volobox', 'VOLOBOX'], ['dailytalking', 'DAILYTALKING']];
/** after every second of them a few words about football, smaller than any sponsor */
const SLOGANS = ['NONAME SOCCER', 'TOP YUVARLAKTIR', 'SON DÜDÜĞE KADAR'];
/** One pane of the boards in the texture, px: a sponsor in its own proportions with a little air on both sides. Three by three of them, all on one ground, so that from far away nothing bleeds from one into the next */
const CELL = { w: 960, h: 200, ad: (200 * 700) / 150, ground: '#1e2127' };
/** how wide a pane is on boards of this height, m: nothing is stretched. The face of those round the pitch is 0.935 m high */
const pane = (height: number) => (height * CELL.w) / CELL.h, PANE = Math.round(pane(0.935) * 10) / 10;
/** pics = the drawings of ADS, null = not there */
export function ledTexture(pics: readonly (CanvasImageSource | null)[]): THREE.CanvasTexture {
  const { w, h, ad, ground } = CELL, c = document.createElement('canvas'); c.width = 3 * w; c.height = 3 * h;
  const g = c.getContext('2d')!; g.fillStyle = ground; g.fillRect(0, 0, c.width, c.height); g.textAlign = 'center'; g.textBaseline = 'middle';
  const say = (t: string, x: number, y: number, size: number, colour: string) => { g.font = `${size}px 'Anton'`; g.fillStyle = colour; const wide = g.measureText(t).width; g.save(); g.translate(x + w / 2, y + h * 0.54); if (wide > 720) g.scale(720 / wide, 1); g.fillText(t, 0, 0); g.restore(); };
  for (let i = 0; i < 9; i++) {
    const row = Math.floor(i / 3), x = (i % 3) * w, y = row * h, pic = pics[i - row];
    if (i % 3 === 2) say(SLOGANS[row], x, y, 88, '#ffcf3f'); else if (pic) g.drawImage(pic, x + (w - ad) / 2, y, ad, h); else say(ADS[i - row][1], x, y, 124, '#ffffff');
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 16;
  return t;
}
/** the picture of a message, and how many times it stands there side by side */
export function messageTexture(msg: string, bg: string, fg: string): [HTMLCanvasElement, number] {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
  const g = c.getContext('2d')!; g.fillStyle = bg; g.fillRect(0, 0, 1024, 128);
  g.fillStyle = fg; g.font = "112px 'Anton'"; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = g.measureText(msg).width, n = Math.max(1, Math.floor(1024 / (w + 50)));
  for (let i = 0; i < n; i++) g.fillText(msg, (1024 / n) * (i + 0.5), 72);
  return [c, n];
}
/** How bright the boards are behind the net while a goal is on them (luminance): darker than the ball, a white glove and the news beside it, but never black */
const HUSH = 0.04;
/** The news on the boards. That of a goal keeps quiet wherever somebody looks at it through a net: ball and glove are in front of it there. Instead of letters and flashes a slow, dark light in the colour of the scorers runs along.
 *  It depends on the lens and not on the place, so it is right from the side as well, where other boards are behind the net than from the front. A word goes out as a whole before it gets there: none is ever cut. Needs vW, vN, uTime, uMsg */
const NEWS = /* glsl */ `
uniform vec4 uGoal; uniform vec3 uGoalC;      // the ground of the letters and how many words there are in the picture, 0 = this is not about a goal; the light behind the net
float net(vec3 p, float end){      // 1 = the line of sight to p goes through the net at this end, or passes it by less than .4 m, 0 = by more than 2.4 m, or it ends at p before it gets there. The net is a box, d the way there on the ground, l = how far p is and f = how far the net
  vec3 c = cameraPosition; vec2 d = p.xz - c.xz, g = vec2(end * ${(F.HX + F.GD / 2).toFixed(2)}, 0.) - c.xz; float l = length(d), rise = (p.y - c.y) / l; d /= l; float f = dot(g, d);
  float beside = abs(g.x * d.y - g.y * d.x) - dot(abs(d), vec2(${F.GW.toFixed(2)}, ${(F.GD / 2).toFixed(2)})), over = c.y + rise * f - abs(rise) * dot(abs(d), vec2(${(F.GD / 2).toFixed(2)}, ${F.GW.toFixed(2)})) - ${F.GH.toFixed(2)};
  return smoothstep(0., 1., min(f, l - f)) * (1. - smoothstep(.4, 2.4, max(beside, over)));
}
float behind(vec3 p){ return max(net(p, 1.), net(p, -1.)); }
vec3 news(float s, float v, float rep){
  bool goal = uGoal.w > 0.; vec3 way = vec3(vN.z, 0., -vN.x); if (goal && vW.y < 3.) s = dot(vW, way);      // round the pitch its words run on from one board to the next
  float u = s / rep + uTime * .35, beat = .75 + .5 * step(.5, fract(uTime * 3.)); vec3 ms = texture2D(uMsg, vec2(u, v)).rgb * beat; if (!goal) return ms;
  float quiet = behind(vW), word = 0., from = (floor(u * uGoal.w) / uGoal.w - u) * rep;      // metres back to where this word begins
  for (int i = 0; i < 3; i++) word = max(word, behind(vW + way * (from + .5 * float(i) * rep / uGoal.w)));      // its beginning, its middle and its end, the same three for all of its letters: so they go out together. They are 2.75 m apart at most, and a net hides more than 3 m of whatever is behind it
  vec3 ground = uGoal.rgb * beat, light = uGoalC * (.8 + .2 * (1. - v) + .4 * (.5 + .5 * cos(6.2832 * (dot(vW, way) / 8. + uTime * .3))));
  return mix(ground, light, quiet) + (ms - ground) * (1. - word);
}`;

/** The parts of a ground, one mesh and one material each, and what art/build_stadium.py and art/build_compact.py write for each of them: see loadPack(). Both grounds are drawn by the same programs, so it is the same for both */
const PARTS = ['bowl', 'glass', 'ribbon', 'roof', 'steel', 'dark'] as const;
const SHELL: Record<string, string> = Object.fromEntries(PARTS.flatMap((p) => [[`${p}.position`, 'float32 3 false'], [`${p}.normal`, 'int16 4 true'], [`${p}.color`, 'uint8 4 true'], [`${p}.uv`, 'float32 2 false'], [`${p}.index`, 'uint32 1 false']]));

/** a lamp: where it hangs, the spot it looks at, how big it is, and its light: 0 = its face alone, 1 = it glares into the lens, 2 = and is a shaft in the air */
type Lamp = [at: THREE.Vector3, to: THREE.Vector3, size: number, light: 0 | 1 | 2];

export class Stadium {
  group = new THREE.Group();
  near: THREE.Object3D[] = [];
  screens: THREE.Mesh[] = [];
  screenMat!: THREE.ShaderMaterial;
  /** what the boards show while a last attack is on, under the news and over the sponsors */ last = new LastLight();
  u = { ...this.last.u, uTime: { value: 0 }, uAds: { value: null as THREE.Texture | null }, uMsg: { value: null as THREE.Texture | null }, uEvent: { value: 0 }, uPow: { value: 1 }, uNearCut: { value: 0 }, uTeam: { value: new THREE.Color('#c5081c') }, uTeam2: { value: new THREE.Color('#08a3a0') }, uFlash: { value: 0 }, /** see NEWS */ uGoal: { value: new THREE.Vector4(0, 0, 0, 0) }, uGoalC: { value: new THREE.Color() }, ...airU };
  private msgCanvas = new THREE.CanvasTexture(messageTexture('NONAME SOCCER', '#05070c', '#ff3b1f')[0]);

  async init(scene: THREE.Scene) {
    // both grounds come behind the loading screen and side by side, so another home side costs nothing later on. Without the compact one everybody plays in the big one. The boards are complete before anybody sees them
    const [pack, small, pics] = await Promise.all([loadPack('stadium', SHELL), loadPack('stadium-compact', SHELL).catch((e) => { console.warn('stadium-compact okunamadı', e); return null; }), Promise.all(ADS.map(([file]) => loadImage(`sponsors/${file}.svg`)))]);
    this.u.uAds.value = ledTexture(pics);
    this.msgCanvas.colorSpace = THREE.SRGBColorSpace; this.msgCanvas.wrapS = THREE.RepeatWrapping; this.msgCanvas.anisotropy = 8; this.u.uMsg.value = this.msgCanvas;
    const VS = /* glsl */ `
      varying vec3 vW, vN, vL; varying vec2 vUv;
      void main(){ vUv = uv; vN = normal; vL = pow(max(color.rgb, 0.), vec3(2.2)) * 4.; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
    const H = /* glsl */ `
      varying vec3 vW, vN, vL; varying vec2 vUv;
      uniform float uTime, uEvent, uPow, uFlash, uLed; uniform sampler2D uAds, uMsg; uniform vec3 uTeam, uTeam2;${STANDS}${IN_WAY}${LASTLIGHT}${NEWS}
      vec3 far(vec3 c){ return mix(c, uHaze, mist(vW)); }
      float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      vec3 led(float s, float v, float pane, float rep, vec3 ring){           // one sponsor to a pane of so many metres, every 7 s a wipe brings another one; the news runs along once every rep metres; ring = where it runs, see lastBall()
        float pan = s / pane, cyc = floor(uTime / 7.), tr = smoothstep(0., .6, fract(uTime / 7.) * 7.);
        vec2 d = vec2(fract(pan), v);
        float wipe = step(d.x + (v - .5) * .12, tr * 1.2);
        float q = floor(pan) + (cyc - 1. + wipe) * 4.; q -= 9. * floor((q + .5) / 9.);      // which of the nine, whole numbers all the way: a mod() may land on either side
        float row = floor((q + .5) / 3.);
        vec2 uvA = vec2(q - 3. * row + d.x, 2. - row + v) / 3.;
        vec3 ad = textureGrad(uAds, uvA, dFdx(vec2(pan, v) / 3.), dFdy(vec2(pan, v) / 3.)).rgb;
        return mix(lastBall(ad, v, ring), news(s, v, rep), uEvent);
      }
      bool bay(vec3 p){ return p.y < 3. && p.z < ${(0.08 - BAY.front).toFixed(2)} && p.z > ${(-0.1 - BAY.back).toFixed(2)} && abs(abs(p.x) - ${BAY.x.toFixed(2)}) < ${(BAY.half - 0.01).toFixed(2)}; }      // wall and rows make way for the dugouts
      void cut(){ if ((vW.y > .2 && inWay(vW)) || bay(vW)) discard; }${COMPACT}
    `;
    const RIBBON = ringLength(SD.upp[0][0] - 1), band = RIBBON / Math.round(RIBBON / pane(1.2));      // the ribbon is 1.2 m high, and its panes come out even where it closes
    const ring = (x: number, z: number, r: number) => `vec3(${[x, z, r].map((v) => v.toFixed(2)).join(', ')})`;
    const mat = (fs: string, side: THREE.Side = THREE.DoubleSide) => new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VS, fragmentShader: H + fs + '\n', side, vertexColors: true });
    const mats: Record<(typeof PARTS)[number], THREE.ShaderMaterial> = {
      bowl: mat(`void main(){ cut();
        if (compact()) gl_FragColor = vec4(far(masonry()), 1.);
        else {
        float up = step(.6, vN.y); float n = .8 + .4 * n2(vW.xz * 1.7) ;
        vec3 seat = mix(vec3(.10, .115, .15), uTeam * .55, step(.5, fract(vUv.x / 26.)) * step(vW.y, 11.) );
        vec3 c = mix(seat * .72, vec3(.26, .27, .30) * n * .46, up);             // a full stand keeps the light off its own steps
        if (vW.y < 1.5 || (vW.y > 10.8 && vW.y < 14.8)) c = vec3(.22, .235, .27) * n;
        gl_FragColor = vec4(far(c * (vL * .8 * uPow * uFlood + vec3(.012, .016, .030) + daylight(vW, normalize(vN)))), 1.); }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`),
      glass: mat(`void main(){ cut();
        // a row of boxes with real depth behind the glass: lamps under the ceiling, a back wall, guests at the window
        const vec3 S = vec3(4.2, 2.4, 3.4); float b = floor(vUv.x / S.x); vec3 v = normalize(vW - cameraPosition), t = normalize(vec3(-vN.z, 0., vN.x) + 1e-5);
        float sg = sign(dFdx(vUv.x) * dFdx(dot(vW, t)) + dFdy(vUv.x) * dFdy(dot(vW, t))); vec3 o = vec3(fract(vUv.x / S.x) * S.x, clamp(vUv.y, 0., 1.) * S.y, 0.), d = vec3(dot(v, t) * sg, v.y, max(.06, abs(dot(v, vN))));
        float fr = smoothstep(.05, .08, min(o.x, S.x - o.x)) * smoothstep(.05, .09, min(o.y, S.y - o.y));
        if (compact()) fr = smoothstep(.04, .07, min(abs(fract((o.x - 1.25) / .85 + .5) - .5) * .85, abs(fract(o.y / 1.2 + .5) - .5) * 1.2));      // the houses have sash windows instead, two panes across and two up
        vec2 e = (step(0., d.xy) * S.xy - o.xy) / (d.xy + sign(d.xy) * 1e-4); float k = min(min(e.x, e.y), S.z / d.z); vec3 p = o + d * k;
        float on = step(.14, h(vec2(b, 3.))), back = step(S.z - .02, p.z), top = step(S.y - .02, p.y) * (1. - back); vec3 warm = mix(vec3(1., .62, .32), vec3(.62, .78, 1.), step(.74, h(vec2(b, 9.))));
        vec3 c = warm * mix(.16, .34, back) * (.55 + .5 * p.y / S.y); vec2 lm = vec2(p.x / 1.05, p.z / 1.13); lm = fract(lm) - .5; c += warm * top * smoothstep(.20, .10, length(lm)) * 2.4;
        vec2 tv = abs(p.xy - vec2(2.1 + (h(vec2(b, 5.)) - .5) * 1.6, 1.62)); c = mix(c, vec3(.10, .32, .16) + .16 * step(.8, h(vec2(b, floor(uTime * .7)))), back * step(tv.x, .62) * step(tv.y, .35));
        for (int i = 0; i < 2; i++) { vec3 g = o + d * ((.25 + .8 * float(i)) / d.z); float a = g.x / .74 + float(i) * .4, id = floor(a), r = h(vec2(id + b * 6., 2. + float(i))); vec2 w = vec2((fract(a) - .5) * .74 + (r - .5) * .18, g.y - .92 - .22 * r - .05 * abs(sin(uTime * 5. + r * 40.)) * uEvent);
          float m = max(smoothstep(.02, -.02, length(w * vec2(1.12, 1.)) - .125), smoothstep(.02, -.02, max(abs(w.x) - .21 * smoothstep(-.12, -.34, w.y), w.y + .11))) * step(.34, h(vec2(id + b * 6., 7. + float(i))));
          vec3 suit = mix(vec3(.020, .022, .032), vec3(.24, .25, .27), step(.72, r)); c = mix(c, (w.y > -.11 ? vec3(.17, .09, .06) : suit) * (.45 + on * .5), m * step(g.y, S.y) * step(0., g.y)); }
        c = c * mix(.10, 1., on) + vec3(.02, .028, .045) * (.4 + o.y / S.y);
        c = c * uLed + uAmb * (.07 + .55 * pow(max(1. - abs(dot(v, vN)), 0.), 3.));      // by day the panes mirror the sky
        gl_FragColor = vec4(far(mix((compact() ? vec3(.15, .15, .14) : vec3(.05, .055, .065)) * (vL * uFlood + daylight(vW, normalize(vN)) * 3.), c, fr) * uPow), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`),
      ribbon: mat(`void main(){ cut();
        vec3 c = led(vUv.x, vUv.y, ${band.toFixed(5)}, 11., compact() ? ${ring(SD.A - SD.R, SD.B - SD.R, SD.R + CD.front)} : ${ring(SD.A - SD.R, SD.B - SD.R, SD.R + SD.upp[0][0] - 1)}); gl_FragColor = vec4(far(pow(max(c, 0.), vec3(1.1)) * 1.5 * uPow * uLed + .004), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`),
      roof: mat(`void main(){ cut();
        if (compact()) gl_FragColor = vec4(far(roofing()), 1.);
        else {
        float rib = smoothstep(.46, .49, abs(fract(vUv.x / 6.4) - .5));
        vec3 c = mix(vec3(.30, .32, .37), vec3(.12, .13, .16), rib);
        vec3 glow = vec3(.10, .13, .20) * smoothstep(34.5, 37.5, vW.y);
        vec3 day = vN.y > .1 ? uAmb + uSun * max(dot(normalize(vN), uShade[0]), 0.) : uAmb * mix(1.7, .45, rib);      // from below the panels let some of the sky through
        gl_FragColor = vec4(far((c * (vL * 1.6 * uFlood + .035 + day) + glow * .35 * (1. - rib)) * uPow), 1.); }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`),
      steel: mat(`void main(){ cut();
        vec3 c = compact() ? (vUv.y < 1. ? vec3(.045, .115, .08) : vUv.y < 2. ? vec3(.50, .51, .49) : vec3(.30, .32, .34)) : vec3(.55, .58, .64); gl_FragColor = vec4(far(c * (vL * 1.5 * uFlood + vec3(.018, .022, .034) + daylight(vW, normalize(vN))) * uPow), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`),
      dark: mat(`void main(){ cut(); vec3 c = vec3(.020, .024, .036) * (vL * .5 + .1 + daylight(vW, normalize(vN)) * 2.);
        if (vW.y < 9.) { vec2 q = vUv; float dr = smoothstep(.03, .06, q.x) * smoothstep(.97, .94, q.x) * smoothstep(.93, .90, q.y); vec3 lit = vec3(1., .78, .5) * (.10 + .9 * smoothstep(.75, .88, q.y) * smoothstep(.5, .1, abs(q.x - .5))) * (.35 + .65 * q.y); c = mix(vec3(.10, .11, .14) * vL * .4, lit * .55, dr); }
        gl_FragColor = vec4(far(c * uPow), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`),
    };
    const shells = (p: Pack) => PARTS.map((k) => { const m = new THREE.Mesh(packGeometry(p, k), mats[k]); m.frustumCulled = false; this.group.add(m); return m; }), big = shells(pack);

    // ---- pitch-side LED boards
    const bz = F.HZ + 5.2, bx = F.HX + 6.2;
    const bGeo = (x0: number, z0: number, x1: number, z1: number, off: number) => {
      const L = Math.hypot(x1 - x0, z1 - z0), h = 0.98, tx = (x1 - x0) / L, tz = (z1 - z0) / L, nx = -tz, nz = tx, t = 0.16, lean = 0.10;
      const g = new THREE.BufferGeometry(), P: number[] = [], U: number[] = [], N: number[] = [], C: number[] = [], I: number[] = [];
      const q = (a: number[], b: number[], c: number[], d: number[], n: number[], led: boolean) => { const k = P.length / 3; P.push(...a, ...b, ...c, ...d); for (const u of [[off, 0], [off + L, 0], [off + L, 1], [off, 1]]) U.push(u[0], led ? u[1] : -1); for (let i = 0; i < 4; i++) { N.push(...n); C.push(0.5, 0.5, 0.5); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
      const f = (s: number, y: number, d: number) => [x0 + tx * L * s + nx * d, y, z0 + tz * L * s + nz * d];
      q(f(0, 0.05, 0), f(1, 0.05, 0), f(1, h, -lean), f(0, h, -lean), [nx, 0, nz], true);
      q(f(0, h, -lean), f(1, h, -lean), f(1, h, -lean - t), f(0, h, -lean - t), [0, 1, 0], false);
      q(f(1, 0, -lean - t - 0.3), f(0, 0, -lean - t - 0.3), f(0, h, -lean - t), f(1, h, -lean - t), [-nx, 0, -nz], false);
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
      return g;
    };
    const boardMat = mat(`void main(){ cut();
      if (vUv.y < -.5) { gl_FragColor = vec4(vec3(.02, .022, .028) + vec3(.05) * step(.5, vN.y) + .06 * daylight(vW, normalize(vN)), 1.); }
      else {
        vec3 c = led(vUv.x, clamp(vUv.y, 0., 1.), ${PANE.toFixed(2)}, 9., ${ring(bx, bz - 0.1, 0)});
        vec2 px = vec2(vUv.x * 92., vUv.y * 92.); float w = max(fwidth(px.x), fwidth(px.y)); vec2 f = fract(px) - .5;
        float dot_ = mix(smoothstep(.5, .28, length(f)) * 1.7, 1., smoothstep(.25, .8, w));
        gl_FragColor = vec4(far(c * dot_ * 1.75 * uPow * uLed + .003 + .035 * daylight(vW, normalize(vN))), 1.); }      // the sun on the dark face between the diodes
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`);
    const runs: [number, number, number, number][] = [[-54, -bz, 54, -bz], [bx, -35.4, bx, -7.4], [bx, 7.4, bx, 35.4], [-bx, 35.4, -bx, 7.4], [-bx, -7.4, -bx, -35.4], [bx + 0.6, -7.2, bx + 0.6, 7.2], [-bx - 0.6, 7.2, -bx - 0.6, -7.2], [54, bz, -54, bz]];
    let at = 0;      // panes so far. Only whole ones, in the middle of their run: what is left at its ends is less than the air beside a sponsor
    for (const [a, b, c, d] of runs) { const L = Math.hypot(c - a, d - b), n = Math.floor(L / PANE + 0.01), m = new THREE.Mesh(bGeo(a, b, c, d, at * PANE - (L - n * PANE) / 2), boardMat); at += n + 1; this.group.add(m); if (b > 37 && d > 37) this.near.push(m); }

    // ---- giant screens, place() hangs them under the roof or puts them on the houses across from the cameras
    this.screenMat = new THREE.ShaderMaterial({
      uniforms: { tFeed: { value: null }, tOver: { value: null }, uPow: this.u.uPow, uLed: airU.uLed },
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 vU; uniform sampler2D tFeed, tOver; uniform float uPow, uLed; void main(){ vec3 c = texture2D(tFeed, vU).rgb; vec4 o = texture2D(tOver, vU); c = mix(c * 1.1, o.rgb, o.a); vec2 e = min(vU, 1. - vU); gl_FragColor = vec4(c * 1.35 * uPow * uLed * step(.006, e.x) * step(.01, e.y), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    const frame = new THREE.MeshStandardMaterial({ color: '#0b0d12', roughness: 0.5 });
    for (let i = 0; i < 2; i++) {
      const sc = new THREE.Mesh(new THREE.PlaneGeometry(19, 9.2), this.screenMat), bk = new THREE.Mesh(new THREE.BoxGeometry(20, 10.2, 0.8), frame); this.group.add(sc, bk); this.screens.push(sc); this.frames.push(bk);
    }
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), o = { x: 0, z: 0, nx: 0, nz: 0 }, hang = this.lampMaker(), add = (parts: THREE.Mesh[], lamps: Lamp[]) => { const [heads, beams, glare] = hang(lamps); this.group.add(heads, beams, glare); this.halls.push({ all: [...parts, heads, beams, glare], beams, glare }); };
    const lamp = (x: number, y: number, z: number, size: number, light: 0 | 1 | 2): Lamp => [V(x, y, z), V(x * 0.25, 0, z * 0.2), size, light];
    add(big, SD.lamps.map(([x, y, z, nx, nz]): Lamp => [V(x + nx * 0.6, y - 0.4, z + nz * 0.6), V(x * 0.25, 0, z * 0.2), 1, 2]));
    // the compact one comes last. Rows of small lamps along the front of its roofs, only every other one glares, and the two frames on each of the four masts
    if (small) add(shells(small), [
      ...[0, 1, 2, 3].flatMap((side) => (side % 2 ? CD.lamps.side : CD.lamps.end).map((t, i) => { standPoint(side, t, CD.lamps.out, o); return lamp(o.x, CD.lamps.y, o.z, CD.lamps.size, i % 2 ? 0 : 1); })),
      ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([a, b]) => CD.masts.y.map((y) => lamp(a * CD.masts.x, y, b * CD.masts.z, CD.masts.size, 2))),
    ]);
    this.place(0);
    this.buildSky(scene);
    scene.add(this.group);
  }

  /** what belongs to one ground alone, the big one first. Boards and screens belong to both */ private halls: { all: THREE.Object3D[]; beams: THREE.Mesh; glare: THREE.Points }[] = [];
  private frames: THREE.Mesh[] = []; /** the ground one sees */ ground: Ground = 0; /** shafts of light and glare of that ground */ beams!: THREE.Mesh; glare!: THREE.Points;
  /** Another home side, another ground: both have been there since the loading screen, so this only switches between them, without a new object or program. false = it is that one already. Whoever calls it bakes the reflections again */
  show(want: Ground): boolean { const k: Ground = this.halls[want] ? want : 0; if (k === this.ground) return false; this.place(k); return true; }
  private place(k: Ground) {
    this.ground = k; airU.uShade.value[5] = k; this.halls.forEach((q, i) => q.all.forEach((o) => { o.visible = i === k; })); this.beams = this.halls[k].beams; this.glare = this.halls[k].glare;
    this.screens.forEach((sc, i) => {
      const s = i ? 1 : -1, c = CD.screens, size = k ? c.size : 1, bk = this.frames[i]; if (k) sc.position.set(s * c.x, c.y, c.z); else sc.position.set(s * 72, 28.6, 0); sc.rotation.set(0, (-s * Math.PI) / (k ? 4 : 2), 0); sc.rotateX(k ? c.tilt : 0.20);
      bk.position.copy(sc.position); bk.quaternion.copy(sc.quaternion); bk.translateZ(-0.45 * size); sc.scale.setScalar(size); bk.scale.setScalar(size);
    });
  }
  /** rows of the lower tier under the open sky, where somebody may light a flare: in the compact ground the deck begins behind them */
  flareRows(want: Ground) { return SD.low.slice(4, this.halls[want] && want ? CD.low - 1 : 20); }

  /** hangs up lots of lamps, all of them with the same three materials: their faces, the shafts of light below them, the glare round them */
  private lampMaker() {
    // in the compact ground a lens in the near stand has a row of lamps before it: those make way like all the rest
    const WAY = `uniform vec3 uShade[2];${IN_WAY}\n`, away = (at: string) => `if (uShade[1].z > .5 && inWay(${at})) gl_Position = vec4(2., 2., 2., 0.);`;
    // lamp heads: 6x3 LED modules each
    const g = new THREE.PlaneGeometry(4.6, 1.9), faces = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.DoubleSide,
      vertexShader: `varying vec2 vU; ${WAY}void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); ${away('(instanceMatrix * vec4(0., 0., 0., 1.)).xyz')} }`,
      fragmentShader: `varying vec2 vU; uniform float uPow, uLamp; uniform vec3 uAmb; void main(){ vec2 q = fract(vU * vec2(8., 3.)) - .5; float d = smoothstep(.44, .30, length(q)); gl_FragColor = vec4(mix(vec3(.02) + .25 * uAmb, vec3(17., 18.5, 21.) * uLamp, d) * uPow, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    const shafts = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 vU; varying vec3 vW; uniform float uTime, uPow, uBeam;
        float h(vec3 p){ p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
        float n(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
        void main(){ float a = pow(max(0., 1. - abs(vU.x)), 1.8) * pow(clamp(1. - vU.y, 0., 1.), 1.7) * smoothstep(0., .04, vU.y); a *= .55 + .7 * n(vW * .16 + vec3(uTime * .10, uTime * .03, 0.));
          gl_FragColor = vec4(vec3(.62, .74, 1.) * a * .085 * uPow * uBeam, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const halos = new THREE.ShaderMaterial({
      uniforms: { ...this.u, uH: { value: 900 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uH; attribute float big; varying float vA; ${WAY}void main(){ vec4 v = modelViewMatrix * vec4(position, 1.); vA = smoothstep(150., 30., -v.z); gl_Position = projectionMatrix * v; gl_PointSize = uH * .34 * (.6 + .4 * vA) * big; ${away('position')} }`,
      fragmentShader: `uniform float uPow, uLamp; varying float vA; void main(){ vec2 p = gl_PointCoord * 2. - 1.; float r = length(p); float g = pow(max(0., 1. - r), 4.) * .16; float st = max(0., 1. - abs(p.y) * 46.) * pow(max(0., 1. - abs(p.x)), 3.) * .11; gl_FragColor = vec4(vec3(.72, .84, 1.) * (g + st) * uPow * uLamp, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    return (lamps: Lamp[]): [THREE.InstancedMesh, THREE.Mesh, THREE.Points] => {
      const im = new THREE.InstancedMesh(g, faces, lamps.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), gp: number[] = [], gs: number[] = [], beam: number[] = [], bu: number[] = [], bi: number[] = [];
      lamps.forEach(([p, tgt, size, light], i) => {
        M.lookAt(tgt, p, up); q.setFromRotationMatrix(M); M.compose(p, q, new THREE.Vector3(size, size, size)); im.setMatrixAt(i, M); if (light) { gp.push(p.x, p.y, p.z); gs.push(Math.min(1, size)); } if (light < 2) return;
        // soft light shaft: two crossed fans
        const dir = tgt.clone().sub(p).normalize(), side = new THREE.Vector3().crossVectors(dir, up).normalize(), up2 = new THREE.Vector3().crossVectors(side, dir), L = 40;
        for (const [ax, w0, w1] of [[side, 2.3, 11], [up2, 1, 9]] as [THREE.Vector3, number, number][]) {
          const b = beam.length / 3, e = p.clone().addScaledVector(dir, L);
          for (const [c, w, v] of [[p, w0, 0], [e, w1, 1]] as [THREE.Vector3, number, number][]) for (const s of [-1, 1]) { const t = c.clone().addScaledVector(ax, w * s); beam.push(t.x, t.y, t.z); bu.push(s, v); }
          bi.push(b, b + 1, b + 3, b, b + 3, b + 2);
        }
      });
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(beam, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(bu, 2)); bg.setIndex(bi);
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); pg.setAttribute('big', new THREE.Float32BufferAttribute(gs, 1));
      const beams = new THREE.Mesh(bg, shafts), glare = new THREE.Points(pg, halos); im.frustumCulled = beams.frustumCulled = glare.frustumCulled = false; beams.renderOrder = 5; glare.renderOrder = 6; return [im, beams, glare];
    };
  }
  private buildSky(scene: THREE.Scene) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: { uTime: this.u.uTime, uShade: airU.uShade, uSun: airU.uSun, ...skyU }, vertexShader: SKY.vertex, fragmentShader: SKY.fragment,
    })); m.renderOrder = -10; m.frustumCulled = false; scene.add(m);
  }
  /** scorers = the colour of their shirt, if this is the news of a goal */
  message(msg: string, bg: string, fg: string, scorers = '') {
    const [picture, words] = messageTexture(msg, bg, fg), { uGoal, uGoalC } = this.u, c = new THREE.Color(bg); this.msgCanvas.image = picture; this.msgCanvas.needsUpdate = true; uGoal.value.set(c.r, c.g, c.b, scorers ? words : 0); if (!scorers) return;
    c.set(scorers).addScalar(0.003); uGoalC.value.copy(c).multiplyScalar(HUSH / (c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722));      // every shirt as bright as the next one, also a black one
  }
}
