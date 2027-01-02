import * as THREE from 'three';
import { clamp, clamp01, lerp } from '../core/math.ts';
import { F } from '../game/field.ts';
import { inNet, MAX_STROKE, net, netRoof } from '../game/mouth.ts';
import { airU, castU, SUNLIGHT } from './daylight.ts';
import { woodwork } from './woodwork.ts';

/** how the netting is made: metres, and how many meshes of the cloth lie across the back, over the roof and down to the grass */
const HOLE = (2 * F.GW) / 62, LOW = 0.001;
const ACROSS = 50, OVER = 14, DOWN = 18; // simulation grid
const TOP_MESH = Math.round(F.GD / HOLE), BACK_MESH = Math.round(F.GH / HOLE);
/** how it moves, metres and seconds. It has a clock of its own, so that every frame rate and slow motion show the same */
const STEP = 1 / 240, /** a wave runs this fast through it */ WAVE = 8.4, /** 1/s²: what pulls it back to its place, and at the upper ties */ HOME = 54, STAYS = 32000, /** 1/s: how soon it is calm again */ CALM = 2.38, /** neighbours swing together, share of the difference in every step: more of it, and a ripple is gone before it gets anywhere */ TOGETHER = 0.014, /** a thread can be pulled this much longer */ SLACK = 1.15, /** no part of it is ever faster */ FASTEST = 26;
/** How near the middle of the ball gets to the threads, and how near they are when the match turns it round, from inside and from outside: it leaves some room there (mouth.ts). The place itself may fall between two pictures, so a ball that will be there in EARLY seconds has arrived */
const SKIN = F.BALL + 0.015, INSIDE = { side: SKIN, roof: SKIN, back: SKIN }, OUTSIDE = { side: 0.2, roof: SKIN, back: SKIN }, EARLY = 0.005, /** no further than this is it taken for having gone through: from outside the other faces are near as well */ DEEP = { in: MAX_STROKE + F.BALL, out: 0.15 };
/** Wider strikes carry more neighbouring strands with them. The initial
 * impulse forms a pocket, then travels through the shared seams as a ring. */
const GIVE = 0.76, BLOW = { WIDE: 0.30, MORE: 0.315, FROM: 9, TO: 31 }, HARDEST = 23.5;
/** During contact follow the same ball as mouth.ts at the net's own frequency.
 * This preserves the turn even if the screen misses the deepest instant. */
const RIDE = { ALONE: 0.06, OVER: 0.12 };
/** The net itself goes the same way on every screen, but on a slow one its deepest moment falls between two pictures: the pocket has come and is half gone again. So a picture that has FROM steps in it or more, 40 a second or fewer, shows the net as it was in that moment if otherwise neither this picture nor the last one had SHARE of it. A faster screen gets every picture as it was */
const SLOW = { FROM: 6, SHARE: 0.92 };
/** The cloth right behind the ball stops with it and comes home with it, only what is around it is free to swing. How wide that is and how far behind the ball, metres; how much of the difference goes in every step: with more of it the deepest moment is over before a slow screen has shown it; the last metres in which it slows down again; and faster than FAST m/s the ball is still on its way in: there it is the blow that carries the net */
const LEAD = { WIDE: 0.32, NEAR: 0.65, KEEN: 0.38, EASE: 0.12, FAST: 5 };
/** what one sees of it: radius of a thread and of either half of the cord along the seams, metres. LOOSE = square of the length a thread hangs at, in lengths it can be pulled to */
const THREAD = 0.0032, CORD = 0.007, LOOSE = 1 / (SLACK * SLACK);
/** the thread is laid of two strands: turns of them from knot to knot; and how much bigger than it its knots are */
const TWIST = 14, KNOT = 2.2;
type Face = keyof typeof INSIDE;
const AXES = ['x', 'y', 'z'] as const;

const T = new THREE.Triangle(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), N = new THREE.Vector3(), P = new THREE.Vector3(), V = new THREE.Vector3(), W = new THREE.Vector3(), SHARE = [0, 0, 0];

/** Goal frame and netting. The net hangs still until the ball touches it: then it gives way where it is hit, the blow runs through it and it swings back into its place. In here x goes into the goal, y up, z to the side */
export class Goal {
  group = new THREE.Group(); side: 1 | -1;
  /** the cloth: place, place one step ago, pace and where it hangs at rest. `free` 0 = tied to the wood */
  private p!: Float32Array; private was!: Float32Array; private v!: Float32Array; private rest!: Float32Array; private free!: Float32Array; private home!: Float32Array;
  /** threads from knot to knot: both ends, how they lie at rest, greatest length squared, pull */
  private ends!: Uint16Array; private lay!: Float32Array; private most!: Float32Array; private pull!: Float32Array;
  /** triangles of knots, the way out of the goal through each of them, and the face they belong to: 0 back, 1 roof, 2 and 3 the sides */
  private tri!: Uint16Array; private out!: Float32Array; private face!: Uint8Array; private near!: Uint16Array; private count = 0;
  /** what is drawn: a corner has vertices for both sheets that meet there */
  private of!: Uint16Array; private index!: Uint16Array; private shown!: Float32Array; /** how far the threads at a knot are pulled: 0 = they hang, 1 = they give no more */ private tight!: Float32Array; private geo = new THREE.BufferGeometry();
  private awake = false; private bent = false; /** fastest and furthest part of it in the last step */ private fast = 0; private far = 0; private still = 0; private acc = 0;
  /** the ball in this picture and in the last one, the pace it has come with and how long ago that was */
  private to = new THREE.Vector3(); private from = new THREE.Vector3(); private way = new THREE.Vector3(); private age = 0; /** m/s, as the picture shows it: from the last place to this one */ private go = new THREE.Vector3();
  /** what the match said its pace was in the last picture; and the next one belongs to another scene */ private last = new THREE.Vector3(); private fresh = false;
  /** the ball from the touch on, in the measure of mouth.ts, and where it was a step ago; seconds since the touch, see RIDE; its pace in this step, m/s */
  private ride = { netStroke: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }; private turn = { x: 0, y: 0, z: 0, left: STEP }; private rode = RIDE.OVER; private run = new THREE.Vector3();
  /** the cloth in its deepest moment since the last picture, and how deep that was, metres; 0 = nobody has to know, see SLOW */ private deep!: Float32Array; private top = 0;
  /** 1 = the ball is in the net, -1 = behind the line but outside, 0 = in front */ private where = 0; /** seconds until a face can be hit anew */ private busy = [0, 0, 0, 0];
  /** post or bar have been hit: how hard, and how long the picture may take to get there */ private knock = 0; private wait = 0;

  constructor(side: 1 | -1) {
    this.side = side; this.frame(); this.weave(); this.shade(); this.group.position.x = side * F.HX; this.group.rotation.y = side > 0 ? 0 : Math.PI;
  }

  /** posts, bar and all that holds the netting. The stays are tied to its upper corners, where roof, back and sides meet: whatever moves those moves the ropes */
  private frame() {
    const tug = [new THREE.Vector3(), new THREE.Vector3()], corner = [OVER * (ACROSS + 1), OVER * (ACROSS + 1) + ACROSS];
    this.group.add(...woodwork([F.GD, netRoof(F.GD, F.GW)], tug, () => corner.forEach((knot, i) => tug[i].fromArray(this.shown, knot * 3).sub(V.fromArray(this.rest, knot * 3)))));
  }

  /** one sheet over roof and back, one on either side, sewn together at the corners: there they share their knots */
  private weave() {
    const { GW, GD } = F, at: number[] = [], free: number[] = [], home: number[] = [], of: number[] = [], uv: number[] = [], rim: number[] = [], index: number[] = [], ends: number[] = [], face: number[] = [];
    const knot = (x: number, y: number, z: number, wood: boolean, grass: boolean) => { at.push(x, Math.max(LOW, y), z); free.push(wood || grass ? 0 : 1); home.push(HOME); return free.length - 1; };
    const sheet = (nu: number, nv: number, id: (i: number, j: number) => number, /** hole across, hole down, metres to the cord at the side and to that above or below: two numbers, or the triangle in a corner would not know where its cords are */ paint: (i: number, j: number) => [number, number, number, number], which: (j: number) => number, sewn = 0) => {
      const b = of.length, thread = (a: number, c: number) => { if (a >= sewn || c >= sewn) ends.push(a, c); };
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const k = b + j * (nu + 1) + i, [u, w, ...r] = paint(i, j); of.push(id(i, j)); uv.push(u / HOLE, w / HOLE); rim.push(...r); if (i < nu) thread(id(i, j), id(i + 1, j)); if (j < nv) thread(id(i, j), id(i, j + 1));
        if (i < nu && j < nv) { index.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1); face.push(which(j), which(j)); }
      }
    };
    // The same longitudinal and vertical mesh counts meet on both sides
    // of a seam. Changing the simulation resolution cannot break a row of knots.
    const back = (i: number, j: number) => j * (ACROSS + 1) + i;
    for (let j = 0; j <= OVER + DOWN; j++) {
      const x = GD * Math.min(1, j / OVER), down = Math.max(0, (j - OVER) / DOWN);
      for (let i = 0; i <= ACROSS; i++) {
        const z = (2 * i / ACROSS - 1) * GW;
        const k = knot(x, lerp(netRoof(x, z), LOW, down), z, j === 0, j === OVER + DOWN);
        if (j === OVER && (i === 0 || i === ACROSS)) { home[k] = STAYS; free[k] = 0.1; }
      }
    }
    sheet(ACROSS, OVER + DOWN, back, (i, j) => {
      const z = 2 * GW * i / ACROSS;
      const row = j <= OVER ? TOP_MESH * j / OVER : TOP_MESH + BACK_MESH * (j - OVER) / DOWN;
      return [z, row * HOLE, Math.min(z, 2 * GW - z), Math.min(Math.abs(row - TOP_MESH), TOP_MESH + BACK_MESH - row) * HOLE];
    }, (j) => j < OVER ? 1 : 0);
    const sewn = free.length;
    for (const s of [-1, 1]) {
      const edge = s < 0 ? 0 : ACROSS, own: number[] = [];
      for (let j = 0; j <= DOWN; j++) for (let i = 0; i <= OVER; i++) {
        const x = GD * i / OVER, y = lerp(netRoof(x, s * GW), LOW, j / DOWN);
        own.push(j === 0 ? back(edge, i) : i === OVER ? back(edge, OVER + j) : knot(x, y, s * GW, i === 0, j === DOWN));
      }
      sheet(OVER, DOWN, (i, j) => own[j * (OVER + 1) + i], (i, j) => [
        TOP_MESH * HOLE * i / OVER, BACK_MESH * HOLE * j / DOWN,
        GD * (1 - i / OVER), BACK_MESH * HOLE * Math.min(j, DOWN - j) / DOWN,
      ], () => s < 0 ? 2 : 3, sewn);
    }
    const n = free.length; this.rest = new Float32Array(at); this.p = this.rest.slice(); this.was = this.rest.slice(); this.deep = this.rest.slice(); this.shown = this.rest.slice(); this.v = new Float32Array(n * 3); this.tight = new Float32Array(n * 3); this.free = new Float32Array(free); this.home = new Float32Array(home);
    // threads and triangles count in numbers, not in knots: 3 for each
    this.ends = new Uint16Array(ends.map((k) => k * 3)); this.of = new Uint16Array(of.map((k) => k * 3)); this.index = new Uint16Array(index); this.tri = new Uint16Array(index.map((k) => of[k] * 3)); this.face = new Uint8Array(face); this.near = new Uint16Array(face.length);
    const m = ends.length / 2; this.lay = new Float32Array(m * 3); this.most = new Float32Array(m); this.pull = new Float32Array(m);
    for (let l = 0; l < m; l++) { const a = ends[l * 2] * 3, c = ends[l * 2 + 1] * 3; let d = 0; for (let k = 0; k < 3; k++) { const x = (this.lay[l * 3 + k] = this.rest[c + k] - this.rest[a + k]); d += x * x; } this.most[l] = d * SLACK * SLACK; this.pull[l] = (WAVE * WAVE * STEP) / Math.max(d, 0.0064); }
    this.out = new Float32Array(index.length); for (let t = 0; t < index.length; t += 3) { this.corners(this.rest, t).getNormal(N); T.getMidpoint(C); if (N.x * (C.x - 0.6) + N.y * (C.y - 1.2) + N.z * C.z < 0) N.negate(); N.toArray(this.out, t); }
    const { geo } = this; for (const [name, size] of [['position', 3], ['normal', 3], ['taut', 1]] as const) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(of.length * size), size).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('rim', new THREE.Float32BufferAttribute(rim, 2)); geo.setIndex(new THREE.BufferAttribute(this.index, 1)); this.draw(1);
    // wherever a ball may push it, it stays in this sphere: a goal that is not in the picture costs nothing
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(1.2, 1.3, 0), 5.8); const net = new THREE.Mesh(geo, this.threads()); net.name = 'net'; net.renderOrder = 2; net.receiveShadow = true; this.group.add(net);
  }

  /** What the netting takes of the light on the grass. A thread is far finer than anything a shadow map can hold, so the very same cloth is laid flat on the ground, once along each of the lights whose shadows the frame throws as well (castU in daylight.ts). It bulges with the net, falls the way every other shadow falls, is crisp where the netting comes down to the grass and melts the higher a thread hangs */
  private shade() {
    const { geo } = this, lamps = castU.uCast.value.length, flat = new THREE.InstancedBufferGeometry(), num = (x: number) => x.toFixed(5); for (const name of ['position', 'uv']) flat.setAttribute(name, geo.attributes[name]); flat.setIndex(geo.index);
    flat.setAttribute('lamp', new THREE.InstancedBufferAttribute(Float32Array.from({ length: lamps }, (_, i) => i), 1)); flat.instanceCount = lamps; flat.boundingSphere = new THREE.Sphere(new THREE.Vector3(1.2, 0, 0), 10);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uCast: castU.uCast, uShade: airU.uShade }, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -3,
      vertexShader: `attribute float lamp; uniform vec4 uCast[${lamps}]; varying vec2 vN; varying float vSoft, vDark; ${SUNLIGHT}
        void main(){
          vec4 c = uCast[int(lamp + .5)]; vec3 q = (modelMatrix * vec4(position, 1.)).xyz, p = vec3(q.x + c.x * q.y, .02, q.z + c.y * q.y); vN = uv; vSoft = c.z * q.y / ${num(HOLE)};
          vDark = c.w * (lamp < .5 ? sunlight(vec3(p.x, 0., p.z)) : 1.);      // where the roof is in the way of the sun there is nothing left to take
          gl_Position = c.w > 0. ? projectionMatrix * viewMatrix * vec4(p, 1.) : vec4(0., 0., 2., 1.);
        }`,
      // threads one hole apart: a soft line whose edge is as wide as a pixel or as what the lamp blurs, whichever is more, and always the same amount of shadow. Before two lines could run into each other they are an even breath of it, so nothing beats against the pixels
      fragmentShader: `varying vec2 vN; varying float vSoft, vDark;
        float thrown(float u, float px){ float d = abs(fract(u + .5) - .5), e = max(sqrt(px * px + vSoft * vSoft) + ${num((1.15 * THREAD) / HOLE)}, ${num((1.875 * 1.15 * THREAD) / HOLE)}), k = max(1. - d * d / (e * e), 0.); return mix(${num((1.875 * 1.15 * THREAD) / HOLE)} / e * k * k, ${num((2 * 1.15 * THREAD) / HOLE)}, smoothstep(.26, .46, e)); }
        void main(){ float a = thrown(vN.x, length(vec2(dFdx(vN.x), dFdy(vN.x)))), b = thrown(vN.y, length(vec2(dFdx(vN.y), dFdy(vN.y)))); gl_FragColor = vec4(0., 0., 0., vDark * (a + b - a * b)); }`,
    });
    const m = new THREE.Mesh(flat, mat); m.name = 'shade'; m.renderOrder = 1; this.group.add(m);
  }

  private threads() {
    // all of it has nearly one colour: one pass is enough, whichever thread is drawn first
    const mat = new THREE.MeshStandardMaterial({ color: '#eef1f3', side: THREE.DoubleSide, forceSinglePass: true, transparent: true, roughness: 0.9, depthWrite: false }), num = (x: number) => x.toFixed(5);
    mat.onBeforeCompile = (s) => {
      s.uniforms.uBall = { value: this.to }; const own = 'varying vec2 vN, vRim; varying float vTaut; varying vec3 vAt;';
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 rim; attribute float taut; ${own}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvN = uv; vRim = rim; vTaut = taut; vAt = position;');
      // A thread is as thick as it is from wherever one looks, so a pocket or a wave that turns away gets denser. One finer than a pixel stays a pixel wide and pales instead, and where they stand too close for the picture they become an even veil: nothing crawls, nothing is lost, and netting seen edge on is no white wall
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${own} uniform vec3 uBall;`).replace('#include <map_fragment>', `
        vec2 ax = vec2(dFdx(vN.x), dFdy(vN.x)), ay = vec2(dFdx(vN.y), dFdy(vN.y)), px = vec2(length(ax), length(ay)) + 1e-6, veil = smoothstep(.25, .6, px);      // holes in a pixel
        float m = abs(vViewPosition.z * dFdx(vViewPosition.x / vViewPosition.z)) + 1e-7;      // metres in a pixel. From here on everything is measured in pixels
        float r = ${num(THREAD)} / m, wide = max(r, .65), pale = pow(r / wide, .55), near = smoothstep(.7, 1.6, r), close = smoothstep(2., 4., r);      // near: one sees that a thread is round. close: and how it is laid
        float sag = (.008 + .018 * fract(sin(dot(floor(vN + vec2(0., .5)), vec2(12.99, 78.23))) * 437.58)) * (.5 - .5 * cos(6.28318 * vN.x)) * (1. - min(vTaut, 1.)) * (1. - veil.x);      // from knot to knot it hangs through, each one a little differently, until it is pulled straight
        vec2 off = (fract(vN - vec2(0., sag) + .5) - .5) / px, full = 2. * wide * px, ink = min(mix(.115, .34, close) / full, pale), line = mix(clamp(wide + .5 - abs(off), 0., 1.) * ink, full * ink, veil);      // from afar no more than this share of what is behind it is covered by either half of the threads: ball, boards and faces stay clear
        float kd = length(off) / (${num(KNOT)} * r), knot = clamp(${num(KNOT)} * r + .5 - length(off), 0., 1.) * min(1., 2. * r) * (1. - max(veil.x, veil.y));
        vec2 ex = vec2(dFdx(vRim.x), dFdy(vRim.x)), ey = vec2(dFdx(vRim.y), dFdy(vRim.y)), el = max(vec2(length(ex), length(ey)), .2 * m), seam = vRim / el;
        float cr = ${num(CORD)} / m, cw = max(cr, .65), hem = min(seam.x, seam.y), rope = clamp(cw + .5 - hem, 0., 1.) * pow(cr / cw, .5);      // the cord along the seams
        diffuseColor.a = .96 * max(line.x + line.y - line.x * line.y, max(knot, rope)); if (diffuseColor.a < .01) discard;
        bool down = line.x > line.y; vec2 roll = clamp(off / wide, -1., 1.);      // down: this thread runs down the net, not across it
        float lay = down ? vN.y * ${num(TWIST)} + roll.x * .3 : vN.x * ${num(TWIST)} + roll.y * .3, laid = close * (1. - knot) * (1. - smoothstep(.18, .42, ${num(TWIST)} * (down ? px.y : px.x)));      // the groove between its strands, as long as there are pixels enough for it
        diffuseColor.rgb *= (1. + laid * (.06 - .34 * smoothstep(.55, 1., abs(fract(lay) - .5) * 2.))) * (1. - .35 * close * smoothstep(.55, 1., kd) * (1. - smoothstep(1.1, 1.8, kd)));      // and it is dark where a thread goes into a knot
        diffuseColor.rgb *= mix(vec3(1.), vec3(.86, 1., .84), .6 * exp(-3. * max(vAt.y, 0.)));      // the lawn below gives it a breath of green
        diffuseColor.rgb *= mix(.55, 1., smoothstep(0., .2, distance(vAt, uBall) - ${num(F.BALL)}));      // the ball takes the light from what lies against it
        float shade = (1. - .30 * exp(-7. * max(vAt.x, 0.))) * (1. - .26 * exp(-6. * max(vAt.y, 0.))) * (1. - .12 * exp(-9. * min(vRim.x, vRim.y)));      // less light gets in behind posts and bar, down to the grass and into the folds of the seams`)
        // Threads are round and never quite black: a side that looks away from the light still gets some of it from above. But roof, back and sides each have a light of their own, and whoever looks up at the roof sees its shady side: that gives the net its depth
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 lean = down ? ax / px.x * roll.x : ay / px.y * roll.y; lean = mix(lean, (ax / px.x * off.x + ay / px.y * off.y) / (${num(KNOT)} * r), knot);
          if (rope > max(line.x, line.y)) lean = (seam.x < seam.y ? ex / el.x : ey / el.y) * min(hem / cw, 1.);
          vec3 sky = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); float rise = dot(normal, sky); shade *= 1. - .30 * smoothstep(.15, .95, -rise);
          normal = normalize(normal + sky * ((abs(rise) - rise) * .85 + .22) + vec3(lean * near, 0.)); }`)
        // cloth is no lamp: under no sun and no floodlight does it reach the 1 from which on the picture blooms
        .replace('#include <opaque_fragment>', 'outgoingLight *= shade / max(1., .38 + max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)));\n#include <opaque_fragment>');
    };
    return mat;
  }

  /** Once for every picture: the ball in the world and its pace, `dt` in the time of the match. Only bends the net */
  update(dt: number, ball: THREE.Vector3, vel: THREE.Vector3) {
    const { from, to, way, last, side } = this; from.copy(to); to.set((ball.x - side * F.HX) * side, ball.y, ball.z * side); V.set(vel.x * side, vel.y, vel.z * side);
    // further than it can have flown: another scene, another angle of the replay. Whoever has less than 30 pictures a second gets no more than a thirtieth of one here, but the ball has gone on for up to a tenth
    // meet() consumes the normal component of way. The last full velocity
    // still bounds the distance covered as the ball loads the back at 30 Hz.
    const gone = from.distanceTo(to), pace = V.length(), most = dt < 0.033 ? 1.6 * dt : 0.12; if (this.fresh || gone > 0.5 + Math.max(pace, way.length(), last.length()) * most || (gone > 1 && !pace) || (gone > 0.5 && this.jumps(most))) this.cut();
    this.fresh = false; last.copy(V); if (dt <= 0) return; this.go.subVectors(to, from).divideScalar(dt);
    // the match has turned the ball round already while the picture, up to a step behind, still shows it on its way into the net: what counts is the pace it had
    const retain = lerp(0.8, 0.97, clamp01((way.x - 9) / 8));
    this.age += dt; if (pace > retain * way.length() || this.age > 0.02 + 2 * dt) { way.copy(V); this.age = 0; }
    if (to.x <= 0) this.where = 0; else if (!this.where) this.where = inNet(ball) ? 1 : -1;
    if (this.knock) this.wood(dt); const rolls = gone > 1e-4; if (!this.awake && !rolls) return;
    this.gather(); if (!this.awake) { if (!this.count && !this.bent) return; this.awake = true; this.fast = 1; this.acc = 0; }
    const time = this.acc + dt, n = Math.floor(time / STEP + 1e-6), slow = n >= SLOW.FROM; this.top = 0; if (slow) this.keep();
    // A low drive can turn against the short hem between two pictures.
    // Follow the incoming path to contact instead of interpolating straight
    // from the incoming frame to the outgoing one and missing the net.
    const turned = this.where > 0 && way.x > 3 && last.x < 0 && from.x < F.GD - F.BALL
      && from.x + way.x * dt >= F.GD - F.BALL && this.busy[0] <= 0;
    for (let k = 1; k <= n; k++) {
      const t = k * STEP - this.acc;
      B.lerpVectors(from, to, clamp01(t / dt));
      if (turned && this.rode >= RIDE.OVER && way.x > 0) B.x = from.x + way.x * t;
      this.step(this.follow(B)); if (slow) this.keep();
    }
    this.acc = Math.max(0, time - n * STEP);
    if (this.fast > 0.02 || this.knock) this.still = 0; else if (this.far < 0.001 && !this.count) { this.hang(); return; } else if (!rolls && (this.still += dt) > 0.3) this.awake = false; /* it leans against a ball that lies there */
    this.draw(this.acc / STEP); this.bent = true;
  }

  /** Post or bar have been hit, at this moment of the match. The netting beside it feels it, and only there */
  shake(a: number) { this.knock = a; this.wait = 1 / 30; }
  /** The next picture is another angle or another moment. Whoever cuts says so: since hard shots come back out of the net the ball may well be next to where it was, and then its place alone does not tell */
  reset() { this.fresh = true; }

  /** back in its place, and asleep */
  private hang() { this.count = this.still = this.acc = this.top = 0; this.rode = RIDE.OVER; if (!this.awake && !this.bent) return; this.p.set(this.rest); this.was.set(this.rest); this.v.fill(0); if (this.bent) this.draw(1); this.awake = this.bent = false; }
  /** nothing that has happened up to now belongs to the next picture */
  private cut() { this.hang(); this.from.copy(this.to); for (const v of [this.way, this.go, this.run]) v.set(0, 0, 0); this.where = this.knock = this.wait = this.age = this.fast = this.far = 0; this.busy.fill(0); }
  /** No ball gets half a metre up or to the side without any pace that way, neither in the last picture nor in this one (V): then it is not the same flight. `time` = the seconds it may have had for it */
  private jumps(time: number) { const { from, to, last, way } = this; return AXES.some((k) => Math.abs(to[k] - from[k]) > 0.5 + Math.max(Math.abs(V[k]), Math.abs(last[k]), Math.abs(way[k])) * time); }

  /** Where the ball is in this step, and its pace in `run`. `b` = on the straight line between two pictures. So shortly after the touch its weight does not matter */
  private follow(b: THREE.Vector3) {
    const { ride, turn, run } = this; run.copy(this.go); if (this.rode >= RIDE.OVER) return b;
    turn.x = ride.x; turn.y = ride.y; turn.z = ride.z; ride.x += ride.vx * STEP; ride.y = Math.max(F.BALL, ride.y + ride.vy * STEP); ride.z += ride.vz * STEP; net(turn, ride, true); this.rode += STEP;
    const k = clamp01((RIDE.OVER - this.rode) / (RIDE.OVER - RIDE.ALONE)); run.lerp(V.set(ride.vx, ride.vy, ride.vz), k); return b.lerp(C.set(ride.x - F.HX, ride.y, ride.z), k);
  }
  /** The ball `b` will be at the threads in `soon` seconds. From here on it is followed, and always from the same moment before the touch, EARLY: wherever in a step it was noticed, the same shot carries the net equally far. If it is followed already, on its way from one face to the next, it goes on from where it is with the pace it has */
  private board(b: THREE.Vector3, soon: number) {
    const { ride, run, way } = this; if (this.rode >= RIDE.OVER) { ride.netStroke = 0; run.copy(way); b.addScaledVector(way, soon - EARLY); b.y = Math.max(F.BALL, b.y); }
    ride.x = F.HX + b.x; ride.y = b.y; ride.z = b.z; ride.vx = run.x; ride.vy = run.y; ride.vz = run.z; this.rode = 0;
  }

  /** the blow on the wood is felt when the ball is seen there */
  private wood(dt: number) {
    const { GW, GH } = F, off = (b: THREE.Vector3) => { const post = P.set(0, clamp(b.y, 0, GH), b.z < 0 ? -GW : GW).distanceTo(b), bar = C.set(0, GH, clamp(b.z, -GW, GW)).distanceTo(b); if (bar < post) P.copy(C); return Math.min(post, bar); }, before = off(this.from), now = off(this.to);
    this.wait -= dt; if (now < before && now > F.BALL + F.POST + 0.06 && this.wait > 0) return; if (before < now) off(this.from);
    const v = this.way.length(); if (v > 0.1) { this.blow(P, D.copy(this.way).multiplyScalar((this.knock * 60 * clamp(v / 25, 0.4, 1.3)) / v), 0.42); this.awake = true; this.fast = 1; } this.knock = 0; this.way.copy(V); /* from here on it flies as it has come off the wood */
  }

  private corners(x: Float32Array, t: number) { const { tri } = this; T.a.fromArray(x, tri[t]); T.b.fromArray(x, tri[t + 1]); T.c.fromArray(x, tri[t + 2]); return T; }
  /** the netting the ball can meet on its way through this picture */
  private gather() {
    const { from, to, p, tri, near } = this, room = 0.72; this.count = 0; if (!this.where || to.x > F.GD + MAX_STROKE + F.BALL || Math.abs(to.z) > F.GW + 0.8 || to.y > F.GH + 0.8) return;
    // At a low frame rate a slanting drive can move across the loaded
    // pocket before the next gather. Include the neighbouring strands
    // still at rest behind the ball, so they can wrap round it.
    const x0 = Math.min(from.x, to.x, this.where > 0 ? F.GD : Infinity) - room, x1 = Math.max(from.x, to.x) + room, y0 = Math.min(from.y, to.y) - room, y1 = Math.max(from.y, to.y) + room, z0 = Math.min(from.z, to.z) - room, z1 = Math.max(from.z, to.z) + room;
    for (let t = 0; t < tri.length; t += 3) { const k = tri[t], x = p[k], y = p[k + 1], z = p[k + 2]; if (x > x0 && x < x1 && y > y0 && y < y1 && z > z0 && z < z1) near[this.count++] = t; }
  }

  private step(b: THREE.Vector3) {
    const { p, v, was, rest, ends, lay, most, pull, free, home } = this, m = most.length;
    // Carry large ripples through the seams after the ball leaves. Suppress
    // the last few millimetres of buzz as the mesh settles.
    const calm = Math.exp(-lerp(5.8, CALM, clamp01(this.far / 0.11)) * STEP);
    was.set(p); if (this.count) { this.meet(b); if (this.where > 0) this.lead(b); }
    // whoever is further from his place than his neighbour pulls him along: that is how a blow runs through the net
    for (let l = 0, a = 0, c = 0, k = 0; l < m; l++) {
      a = ends[l * 2]; c = ends[l * 2 + 1]; k = l * 3; const s = pull[l], x = (p[c] - p[a] - lay[k]) * s + (v[c] - v[a]) * TOGETHER, y = (p[c + 1] - p[a + 1] - lay[k + 1]) * s + (v[c + 1] - v[a + 1]) * TOGETHER, z = (p[c + 2] - p[a + 2] - lay[k + 2]) * s + (v[c + 2] - v[a + 2]) * TOGETHER;
      v[a] += x; v[a + 1] += y; v[a + 2] += z; v[c] -= x; v[c + 1] -= y; v[c + 2] -= z;
    }
    let fast = 0, far = 0;
    for (let i = 0, k = 0; i < free.length; i++, k += 3) {
      if (!free[i]) { v[k] = v[k + 1] = v[k + 2] = 0; continue; }
      const dx = p[k] - rest[k], dy = p[k + 1] - rest[k + 1], dz = p[k + 2] - rest[k + 2], h = home[i] * STEP; let x = (v[k] - dx * h) * calm, y = (v[k + 1] - dy * h) * calm, z = (v[k + 2] - dz * h) * calm, s = x * x + y * y + z * z;
      if (s > FASTEST * FASTEST) { const e = FASTEST / Math.sqrt(s); x *= e; y *= e; z *= e; s = FASTEST * FASTEST; } if (s > fast) fast = s; const d = dx * dx + dy * dy + dz * dz; if (d > far) far = d;
      v[k] = x; v[k + 1] = y; v[k + 2] = z; p[k] += x * STEP; p[k + 1] = Math.max(LOW, p[k + 1] + y * STEP); p[k + 2] += z * STEP;
    }
    // threads do not stretch: around the pocket they draw the rest of the net towards it
    for (let r = 0; r < 2; r++) for (let l = 0; l < m; l++) {
      const a = ends[l * 2], c = ends[l * 2 + 1], dx = p[c] - p[a], dy = p[c + 1] - p[a + 1], dz = p[c + 2] - p[a + 2], d = dx * dx + dy * dy + dz * dz; if (d <= most[l]) continue; const wa = free[a / 3], wc = free[c / 3]; if (!wa && !wc) continue;
      const e = (0.5 * (1 - Math.sqrt(most[l] / d))) / (wa + wc), x = dx * e, y = dy * e, z = dz * e, q = 0.5 / STEP;
      p[a] += x * wa; p[a + 1] += y * wa; p[a + 2] += z * wa; p[c] -= x * wc; p[c + 1] -= y * wc; p[c + 2] -= z * wc; v[a] += x * wa * q; v[a + 1] += y * wa * q; v[a + 2] += z * wa * q; v[c] -= x * wc * q; v[c + 1] -= y * wc * q; v[c + 2] -= z * wc * q;
    }
    if (this.count) this.clear(p, b, v); this.fast = Math.sqrt(fast); this.far = Math.sqrt(far);
  }

  /** the first moment a face is touched: there the ball hands over its pace, once */
  private meet(b: THREE.Vector3) {
    const { near, out, busy, where, way } = this; for (let f = 0; f < 4; f++) busy[f] -= STEP;
    for (let m = 0; m < this.count; m++) {
      const t = near[m], f = this.face[t / 3], name: Face = f > 1 ? 'side' : f ? 'roof' : 'back'; this.corners(this.p, t).closestPointToPoint(b, C); W.subVectors(C, b); N.fromArray(out, t).multiplyScalar(where);
      const s = W.dot(N), into = way.dot(N), reach = (where > 0 ? INSIDE : OUTSIDE)[name] + Math.max(0, into) * EARLY; if (s < -(where > 0 ? DEEP.in : DEEP.out) || W.lengthSq() - (s < 0 ? s * s : 0) > reach * reach) continue;
      if (busy[f] <= 0 && into > 0.8) { // most of it straight through the face, a little along it: a ball from the side leaves a slanting pocket. The middle of it is where the ball will touch, not where it was when it was noticed
        const soon = where > 0 ? clamp((s - SKIN) / into, 0, 2 * STEP) : 0; P.copy(b).addScaledVector(way, soon).addScaledVector(N, SKIN); if (where > 0) this.board(b, soon);
        way.addScaledVector(N, -into); D.copy(N).multiplyScalar(into).addScaledVector(way, 0.3).multiplyScalar(where > 0 ? GIVE : 0.5).clampLength(0, HARDEST);
        const wide = BLOW.WIDE + BLOW.MORE * clamp01((into - BLOW.FROM) / (BLOW.TO - BLOW.FROM));
        this.blow(P, D, wide, where > 0 ? N : null);
      }
      busy[f] = 0.08;
    }
  }
  /** The pocket behind the ball goes no further out than the ball does, and home as fast as the ball does. Left to the blow it would run on when the ball has turned round, and hang there like a second ball. It is only held back, never pushed out, and the ball itself is never touched.
   *  A ball that slips along a face does not take it home: the less of its pace goes straight through the cloth, the less it leads */
  private lead(b: THREE.Vector3) {
    const { p, v, rest, free, run } = this, L = LEAD, pace = run.length(), w = 1 / (2 * L.WIDE * L.WIDE);
    for (let k = 0; k < p.length; k += 3) {
      const dx = p[k] - rest[k], dy = p[k + 1] - rest[k + 1], dz = p[k + 2] - rest[k + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d < 0.02) continue; const out = (run.x * dx + run.y * dy + run.z * dz) / d; if (out > L.FAST) continue;
      const x = p[k] - b.x, y = p[k + 1] - b.y, z = p[k + 2] - b.z, on = (x * dx + y * dy + z * dz) / d, aside = (x * x + y * y + z * z - on * on) * w; if (on < -SKIN || on > L.NEAR || aside > 4) continue;
      const over = (v[k] * dx + v[k + 1] * dy + v[k + 2] * dz) / d - (out < 0 ? out * Math.min(1, d / L.EASE) : out); if (over <= 0) continue;
      const e = (L.KEEN * Math.exp(-aside) * clamp01((2.5 * (Math.abs(out) + 0.5)) / (pace + 0.5) - 1.2) * free[k / 3] * over) / d; v[k] -= dx * e; v[k + 1] -= dy * e; v[k + 2] -= dz * e;
    }
  }
  /** A taut net draws neighbouring strands into the pocket before they
   * spring apart. Project that draw onto the struck face, so it cannot
   * deepen the pocket or kick the ball. No draw for a brush or a post. */
  private blow(at: THREE.Vector3, push: THREE.Vector3, wide: number, normal: THREE.Vector3 | null = null) {
    const { p, v, free } = this;
    // The anchored hem cannot take its half of a low drive. Concentrate
    // that impulse in a narrower strip above it, without drawing the
    // free rows down into the ground.
    const edge = normal ? clamp01((wide - at.y) / (wide - F.BALL)) : 0;
    const gain = 1 + 0.45 * edge, w = (1 + 0.48 * edge) / (2 * wide * wide);
    const draw = normal ? 0.26 * (1 - edge) * push.dot(normal) / wide : 0;
    const nx = normal?.x ?? 0, ny = normal?.y ?? 0, nz = normal?.z ?? 0;
    for (let k = 0; k < p.length; k += 3) {
      const x = p[k] - at.x, y = p[k + 1] - at.y, z = p[k + 2] - at.z;
      const d = (x * x + y * y + z * z) * w;
      if (d > 5) continue;
      const g = Math.exp(-d) * free[k / 3] * gain;
      const along = x * nx + y * ny + z * nz;
      v[k] += (push.x - draw * (x - nx * along)) * g;
      v[k + 1] += (push.y - draw * (y - ny * along)) * g;
      v[k + 2] += (push.z - draw * (z - nz * along)) * g;
    }
  }

  /** Nowhere is the ball in the threads, and the netting never gets to its other side. Measured on whole triangles: the ball does not slip through between the knots either. `v` = and nothing of it goes on towards the ball */
  private clear(x: Float32Array, b: THREE.Vector3, v: Float32Array | null) {
    const { near, tri, out, free, where } = this, deep = where > 0 ? DEEP.in : DEEP.out, low = b.y < SKIN + 0.02;
    // At ground level even the centre-to-hem distance can be less than
    // the normal visual padding. Do not yank the first free row through a
    // pinned one in an attempt to create that extra clearance.
    const skin = Math.min(SKIN, Math.max(F.BALL, b.y - LOW - 0.003));
    for (let r = 0, clean = false; r < (v ? 4 : 14) && !clean; r++) {
      clean = true;
      for (let m = 0; m < this.count; m++) {
        const t = near[m]; this.corners(x, t).closestPointToPoint(b, C); W.subVectors(C, b); N.fromArray(out, t).multiplyScalar(where);
        const s = W.dot(N), beside = Math.max(0, W.lengthSq() - s * s); if (s < -deep || beside >= skin * skin) continue;
        const over = Math.sqrt(skin * skin - beside); if (s >= over || !T.getBarycoord(C, D)) continue; D.toArray(SHARE);
        // straight off the ball as long as it is on the right side, otherwise round to there; along the grass where there is no room below
        const flat = Math.hypot(W.x, W.z); if (s <= 0) W.copy(N).multiplyScalar(over - s); else if (low && W.y < 0 && flat > 0.01) { W.multiplyScalar(Math.sqrt(Math.max(0, skin * skin - W.y * W.y)) / flat - 1); W.y = 0; } else W.multiplyScalar(skin / W.length() - 1);
        let sum = 0; for (let i = 0; i < 3; i++) sum += SHARE[i] * SHARE[i] * free[tri[t + i] / 3]; if (sum < 0.01) continue; /* wood does not give way */ if (over - s > 0.001) clean = false;
        for (let i = 0; i < 3; i++) {
          const k = tri[t + i], e = SHARE[i] * Math.min(1 / sum, 8) * free[k / 3]; if (!e) continue; x[k] += W.x * e; x[k + 1] += W.y * e; x[k + 2] += W.z * e; if (!v) continue;
          const u = v[k] * N.x + v[k + 1] * N.y + v[k + 2] * N.z; if (u < 0) { v[k] -= u * N.x; v[k + 1] -= u * N.y; v[k + 2] -= u * N.z; }
        }
      }
    }
  }

  /** how far the furthest knot is from its place, metres */
  private depth(x: Float32Array) { const { rest } = this; let far = 0; for (let k = 0; k < x.length; k += 3) { const dx = x[k] - rest[k], dy = x[k + 1] - rest[k + 1], dz = x[k + 2] - rest[k + 2]; far = Math.max(far, dx * dx + dy * dy + dz * dz); } return Math.sqrt(far); }
  /** as long as the net turns the ball round: is it deeper now than it has been since the last picture? */
  private keep() { const d = this.rode < RIDE.ALONE ? this.depth(this.p) : 0; if (d > this.top) { this.top = d; this.deep.set(this.p); } }

  /** `k` = how far the picture is on the way from the last step to this one */
  private draw(k: number) {
    const { p, was, shown, deep, top, of, index, geo, ends, most, tight } = this, seen = top && this.depth(shown), at = geo.attributes.position, way = geo.attributes.normal, taut = geo.attributes.taut, x = at.array as Float32Array, n = way.array as Float32Array, pulled = taut.array as Float32Array;
    for (let i = 0; i < p.length; i++) shown[i] = lerp(was[i], p[i], k); if (top && SLOW.SHARE * top > Math.max(seen, this.depth(shown))) shown.set(deep);
    if (this.count) this.clear(shown, this.to, null); tight.fill(0);
    for (let l = 0; l < most.length; l++) { const a = ends[l * 2], c = ends[l * 2 + 1], dx = shown[c] - shown[a], dy = shown[c + 1] - shown[a + 1], dz = shown[c + 2] - shown[a + 2], t = ((dx * dx + dy * dy + dz * dz) / most[l] - LOOSE) / (1 - LOOSE); if (t > tight[a]) tight[a] = t; if (t > tight[c]) tight[c] = t; }
    for (let i = 0, j = 0; i < of.length; i++, j += 3) { const o = of[i]; x[j] = shown[o]; x[j + 1] = Math.max(LOW, shown[o + 1]); x[j + 2] = shown[o + 2]; pulled[i] = tight[o]; } n.fill(0);
    for (let t = 0; t < index.length; t += 3) { // as long as the triangles are large; the shader makes them one metre
      const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3, ux = x[b] - x[a], uy = x[b + 1] - x[a + 1], uz = x[b + 2] - x[a + 2], wx = x[c] - x[a], wy = x[c + 1] - x[a + 1], wz = x[c + 2] - x[a + 2], nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      n[a] += nx; n[a + 1] += ny; n[a + 2] += nz; n[b] += nx; n[b + 1] += ny; n[b + 2] += nz; n[c] += nx; n[c + 1] += ny; n[c + 2] += nz;
    }
    at.needsUpdate = way.needsUpdate = taut.needsUpdate = true;
  }
}
