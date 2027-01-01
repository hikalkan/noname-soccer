import * as THREE from 'three';
import { Rng } from '../core/math.ts';
import type { Ground } from './grounds.ts';
import { IN_WAY, ringLength, ringPoint, SD } from './stadium.ts';
import { BASE, CREST, LAMPS, LOOKS, MAN, SHOW, type Match } from './supporters.ts';
import type { Ev } from '../game/types.ts';

/*
 * The choreography of the supporters. Before the first whistle whole blocks hold up cards, and together they are the crest of the club; after a
 * goal that turns a match they pull their scarves tight over their heads, wave after wave. There is no picture anywhere: who takes part and how
 * far his arms are up is worked out for every single man in SHOW (supporters.ts), his body and his card ask the same question, and every card
 * carries only the piece of the crest that belongs to his seat. Here: which blocks, how a card looks, and when it is time for it.
 */

/** the blocks that take part: the far stand, the home end behind the left goal, the stand behind the right one, the corner of the visitors */
export const FAR = 0, LEFT = 1, RIGHT = 2, GUEST = 3;
/** Metres a crest reaches to either side of its middle: the big one, over all the rows, and the one in the band, the lowest rows the match camera sees of the far stand, where one stands every PITCH metres: between, left and right of the two dugouts, whose places have no people */
export const BIG = 5.8, SMALL = 4.2, PITCH = 17, /** as high as eight rows */ BAND = 3.2, /** the feet of the lowest row that has people all along, over the roofs of the dugouts: there the big ones begin */ OVER = 2.2;
/** What stands behind the crests, and from afar holds the lower rows and the upper ones together: broad stripes of the first colour on the second, one every STEP metres and half as wide, that lean over by LEAN metres for every metre up. CLEAR = from the edge of a crest to the middle of the stripe beside it, without what its lean takes up: so in the band there is exactly one between two crests, and over the band, from the row above it on, they are twice as many */
export const STEP = PITCH / 2, LEAN = 0.75, CLEAR = STEP - SMALL - (LEAN * BAND) / 2, ABOVE = BAND + 0.3;
/** uSpot and uArea of SHOW, for the bowl and for the compact ground. Behind the goals of the bowl the crest stands between two doorways, and nobody there takes part in the lowest rows: that place belongs to the ball and to the painted sheets. Under the upper tier, and as high up the steep deck, it ends */
export const PLACES: Record<Ground, { spot: Float32Array; area: Float32Array }> = [
  [[0, -SD.B, 1, 0, 27, 1, 9.6, 10], [-SD.A, -6.3, 0, -1, 15, 2.6, 9.6, 0], [SD.A, 3.2, 0, 1, 15, 2.6, 9.6, 0], [46, -27, Math.SQRT1_2, Math.SQRT1_2, 15, 1, 9.6, 0]],
  [[0, -SD.B, 1, 0, 27, 1, 10.9, 10], [-SD.A, 0, 0, -1, 17, 2.6, 10.9, 0], [SD.A, 0, 0, 1, 17, 2.6, 10.9, 0], [46, -27, Math.SQRT1_2, Math.SQRT1_2, 15, 1, 4.4, 0]],
].map((l) => ({ spot: new Float32Array(l.flatMap((p) => p.slice(0, 4))), area: new Float32Array(l.flatMap((p) => p.slice(4))) })) as [{ spot: Float32Array; area: Float32Array }, { spot: Float32Array; area: Float32Array }];

/** People of one ground: feet, look + luck + club + zeal (iA), which way they face */
export interface Folk { n: number; P: number[]; A: number[]; F: number[] }
/** in which of these blocks somebody has his place, -1 = in none: the first lines of show(). Who of them has no wish to take part only the shader knows */
export const blockOf = (ground: Ground, x: number, y: number, z: number, guest: boolean) => {
  const f = guest ? GUEST : z > -SD.B && Math.abs(x) < SD.A ? -1 : x < -SD.A ? LEFT : x > SD.A ? RIGHT : FAR; if (f < 0) return -1;
  const { spot, area } = PLACES[ground], o = f * 4, u = (x - spot[o]) * spot[o + 2] + (z - spot[o + 1]) * spot[o + 3], room = 1e-3; return Math.abs(u) < area[o] + room && y > area[o + 1] - room && y < area[o + 2] + room ? f : -1;
};

/** Where the i-th flare burns while something is held up, roll = 0..1: in turn on the left and the right of the far stand and of the home end, always beside the block and never in front of it, so that the smoke is a frame round the picture. It drifts to the right of the far stand (fx.ts), so on the left of it they stand further away. Low down in the open rows: up there it would hang under the roof */
export function flank(ground: Ground, i: number, roll: number): { x: number; y: number; z: number } {
  const far = i % 4 < 2, f = far ? FAR : LEFT, side = i % 2 ? 1 : -1, { spot, area } = PLACES[ground], [d, y] = SD.low[4 + ((i >> 2) % 2)], o = { x: 0, z: 0, nx: 0, nz: 0 };
  // the middle of that block on the way of ringPoint(), which goes round just as `u` does in show()
  const mid = SD.B - SD.R + (far ? 0.75 * ringLength(d) + spot[f * 4] : 0.5 * ringLength(d) - spot[f * 4 + 1]), gap = far ? (side < 0 ? 4 : 1) : 2; ringPoint(d, mid + side * (area[f * 4] + gap + 5 * roll), o); return { x: o.x, y, z: o.z };
}

/** A card, or a scarf between two hands. It lies on his arms, comes up in front of his face, stands over his head and bends a little; nobody holds his quite straight. iR = which way he faces, how high his card is, metres */
export const CARD = {
  vertex: `${BASE}\nattribute vec3 iP; attribute vec4 iA; attribute vec2 iR; uniform float uTime; uniform vec4 uLook[${LOOKS.length * 2}]; uniform vec3 uC1, uC2, uC3, uD1, uD2, uD3; uniform vec2 uPat;
${SHOW}
${LAMPS}${IN_WAY}
    varying vec2 vQ, vS, vG; varying float vL; flat varying vec3 ca, cb, cc, vK; flat varying vec4 vF; flat varying float vMist;
    vec2 spun(vec2 a, float w){ float c = cos(w), s = sin(w); return vec2(a.x * c - a.y * s, a.x * s + a.y * c); }
    void main(){
      vec4 T = show(iP, iA); if (T.x < .02) { gl_Position = vec4(2., 2., 2., 0.); return; }
      int f = int(T.w - .5); vec4 A = uArea[f]; float s = iA.y, scarf = step(1.5, uShow[f].w), wide = girth(T.w), tall = scarf > .5 ? .20 : iR.y, j = rnd(s * 23.9) - .5, k = rnd(s * 57.1) - .5; bool away = iA.z > .5;
      vec3 g = lamps(iP, s) * mix(1.5, 1., sees(iP)) /* smooth paper: in the dim rows it catches more light than wool does */; ca = (away ? uD1 : uC1) * g; cb = (away ? uD2 : uC2) * g; cc = (away ? uD3 : uC3) * g; if (rnd(s * 31.7) > .985) { vec3 h = ca; ca = cb; cb = h; }      // there is always one with his the wrong way round
      // which piece of the picture is his. The first one goes over all the rows. After the turn there is a band of smaller crests for whoever looks down from the other side. vQ = where in the crest, vG = where in the block, metres; vF = how far out the first stripe beside a crest stands and at which height that counts, which way they lean, and whether they do so from the middle to both sides or all the same way
      float u = dot(iP.xz - uSpot[f].xy, uSpot[f].zw), v = iP.y - A.y, low = step(.5, T.y), mid = low < .5 ? A.w * sign(u) : A.x > 22. ? ${PITCH.toFixed(1)} * floor(u / ${PITCH.toFixed(1)} + .5) : 0., foot = low < .5 ? max(${OVER.toFixed(1)} - A.y, 0.) : 0.; vec2 size = low < .5 ? vec2(${BIG.toFixed(2)}, .5 * (A.z - A.y - foot) + .1) : vec2(${SMALL.toFixed(2)}, ${(BAND / 2).toFixed(2)}), q = vec2(u - mid, v - foot + .1) / size - vec2(0., 1.), at = position.xy * vec2(wide, tall);
      vQ = q + at / size; vG = vec2(u, v) + at; vS = position.xy + .5; float m = uWay[f].w; vF = vec4((low < .5 ? A.w + ${BIG.toFixed(2)} : ${SMALL.toFixed(2)}) + ${CLEAR.toFixed(3)} + ${LEAN.toFixed(2)} * size.y, foot + size.y - .1, mod(m, 2.) < .5 ? ${LEAN.toFixed(2)} : -${LEAN.toFixed(2)}, step(1.5, m));
      vK = vec3(away ? uPat.y : uPat.x, low < .5 ? .72 : .30, scarf);
      // its shape, then how he holds it: aslant, turning over, flat on his arms or upright
      float x = position.x * 2., w0 = x * 2.4 + uTime * 5.3 + s * 40.; vec3 a = vec3(position.xy * vec2(wide, tall), .10 * j * x * x), b = vec3(-.40 * j * x / wide, 0., 1.); if (scarf > .5) { a.y -= .07 * (1. - x * x); a.z = .03 * sin(w0); b.x = -.144 * cos(w0) / wide; } else a.z += .006 * sin(w0) * (1. + position.y);
      float up = smoothstep(.15, 1., T.x), loose = 1. - .8 * scarf, turn = .18 * k * loose + 3.14159 * (T.y - low), lay = mix(1.2, .16, up) + .18 * (rnd(s * 77.7) - .5); b = normalize(b); a.xy = spun(a.xy, (.16 * j + .2 * k * (1. - up)) * loose); a.zx = spun(a.zx, turn); b.zx = spun(b.zx, turn); a.zy = spun(a.zy, lay); b.zy = spun(b.zy, lay);
      vec3 h = hands(T.x, wide); a = (a + vec3(0., 1.46 + T.z + h.y, h.z + .02)) * uLook[int(iA.x + .5) * 2].x * (.97 + .06 * rnd(s * 83.)); float sf = sin(iR.x), cf = cos(iR.x); vec3 w = iP + vec3(a.x * cf + a.z * sf, a.y, a.z * cf - a.x * sf);
      if (dot(vec3(b.x * cf + b.z * sf, b.y, b.z * cf - b.x * sf), cameraPosition - w) < 0.) { ca = cb = cc = vec3(.26, .25, .23) * g; }      // from behind it is just paper
      vL = (.22 + .80 * max(dot(b, vec3(.28, .62, .73)), 0.)) * (.90 + .16 * rnd(s * 13.1)) * mix(.50, 1., smoothstep(.2, .9, T.x)); vMist = mist(iP); ${MAN}
    }`,
  fragment: `${BASE}\n${CREST}
    uniform float uPow; uniform vec3 uHaze; varying vec2 vQ, vS, vG; varying float vL; flat varying vec3 ca, cb, cc, vK; flat varying vec4 vF; flat varying float vMist;
    // the stripes behind the crests, 0..1 = the first colour. In the first picture they begin beside the crests, in the band every other one makes way for a crest, and above it all of them go on up to the last row
    float field(bool band){
      float s = abs((vF.w > .5 ? vG.x : abs(vG.x)) - vF.z * (vG.y - vF.y)) - vF.x, k = floor(s / ${STEP.toFixed(2)} + .5); if (band ? vG.y < ${ABOVE.toFixed(2)} && mod(k, 2.) > .5 : k < -.5) return 0.;
      return under(abs(s - k * ${STEP.toFixed(2)}), ${(STEP / 4).toFixed(3)});
    }
    void main(){
      vec3 c; vec2 r = min(vS, 1. - vS);
      if (vK.z > .5) c = (r.x < .07 ? cc : mod(floor(vS.x * 7.), 2.) < .5 ? ca : cb) * mix(.72, 1., smoothstep(0., .2, r.y));
      else { // the crest on its shield: the first colour, the sign of the club in the second, the third round it
        c = mix(cb, ca, field(vK.y < .5)); float e = max(abs(vQ.y), abs(vQ.x) + vK.y * max(-vQ.y - .1, 0.)); if (e < 1.02) c = mix(mix(mix(ca, cb, min(crest(vQ / .84, vK.x), 1.)), cc, smoothstep(.82, .88, e)), c, smoothstep(.97, 1.02, e));
        c *= mix(.78, 1., smoothstep(0., .06, min(r.x, r.y)));
      }
      gl_FragColor = vec4(mix(c * vL * uPow, uHaze, vMist), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

/** everybody in these blocks with something in his hands, one draw call. It is only visible while there is something to see */
export function pile(all: Folk, ground: Ground, m: THREE.Material): THREE.Mesh {
  const P: number[] = [], A: number[] = [], R: number[] = []; for (let i = 0; i < all.n; i++) { const p = all.P.slice(i * 3, i * 3 + 3), a = all.A.slice(i * 4, i * 4 + 4); if (blockOf(ground, p[0], p[1], p[2], a[2] > 0.5) < 0) continue; P.push(...p); A.push(...a); R.push(all.F[i], ground === 1 && p[1] > 5.5 ? 0.54 : 0.42); /* the steep deck has higher steps to cover */ }
  const g = new THREE.InstancedBufferGeometry(), N = 4, V: number[] = [], I: number[] = []; for (let x = 0; x <= N; x++) { V.push(x / N - 0.5, -0.5, 0, x / N - 0.5, 0.5, 0); const k = x * 2; if (x < N) I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setIndex(I); for (const [k, l, n] of [['iP', P, 3], ['iA', A, 4], ['iR', R, 2]] as const) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(l), n)); g.instanceCount = R.length / 2;
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; return mesh;
}

/** Seconds from the end of it until the last one has put his down: in no order at all, see show() */
export const DOWN = 3.4;
/** when they turn over to the second picture: never, or they have begun with it */
const NEVER = 1e6, DONE = -1e6, CARDS = 1, SCARVES = 2;
/** Seconds from the whistle until the first of them turns his card over. The lens swings round to the far stand meanwhile (Game.kickOff: 1.7 s) and sees them do it; by the time it is in its place the last one has, so the match never begins over half of the one picture and half of the other */
const TURN = 0.35;
/** ways a wave goes through a stand (uWay), and nobody knows before the match which one it will be: from the middle outwards, from one side to the other, from the first row to the last */
const WAVES = [[0.045, 0, 0.02], [0, 0.028, 0.03], [0.012, 0, 0.13]];

/** When they do it. It hears of the match what Mood hears, but most of the time it has nothing to say: the welcome, and a goal that turns a match. All times are those of the picture (uTime), so it stands still with it */
export class Tifo {
  /** uShow and uWay of SHOW, straight into the shader */ show = new Float32Array(16); way = new Float32Array(16);
  private on: '' | 'walk' | 'start' | 'surge' = ''; private side = 0; /** the furthest behind either side has been in this match, 0 or less */ private low = [0, 0];
  /** by block: what begins there as soon as they have put down what they hold now. Nothing ever vanishes out of a hand */ private next: (undefined | (() => void))[] = [];
  /** another match: nothing is left of the last one, not even in the air */
  calm() { this.show.fill(0); this.way.fill(0); this.on = ''; this.low = [0, 0]; this.next = []; }
  /** is there anything to see? */
  get busy() { return this.show[3] + this.show[7] + this.show[11] + this.show[15] > 0; }
  private set(f: number, start: number, turn: number, end: number, kind: number, way: number[], pattern = 0) { this.show.set([start, turn, end, kind], f * 4); this.way.set([...way, pattern], f * 4); }
  /** whatever is up comes down now */
  private lower(t: number) { this.next = []; for (let o = 0; o < 16; o += 4) this.show[o + 2] = Math.min(this.show[o + 2], t); }

  /** The welcome, t = now. walk = while both teams come out: the big crests, and at the kick-off that follows they turn their cards over. Without that scene everything begins with the first whistle, behind the goal the lens looks at a moment earlier. The seed of the match decides which way the waves go, so it is another one every time and the same one on both ends of a line */
  welcome(seed: number, t: number, walk: boolean) {
    const S = this.show; if (this.on === 'walk' && !walk) { this.on = 'start'; S[FAR * 4 + 1] = t + TURN; for (const f of [FAR, LEFT, RIGHT, GUEST]) S[f * 4 + 2] = t + (f === GUEST ? 9 : 8.4); return; } if (this.on) return;
    const R = new Rng((seed ^ 0x5bd1e995) >>> 0), way = R.pick(WAVES), far = [way[0], way[1] * (R.chance(0.5) ? 1 : -1), way[2]], ends = [0.02, 0, 0.05], ours = R.int(0, 3), theirs = R.int(0, 3); this.on = walk ? 'walk' : 'start';
    const at = walk ? [0.35, 1.2, 1.2, 1.8] : [0.5, -0.6, -0.6, 1.1], end = t + (walk ? 30 /* that scene is over long before */ : 8.4);
    this.set(FAR, t + at[FAR], walk ? NEVER : DONE, end, CARDS, far, ours); for (const f of [LEFT, RIGHT]) this.set(f, t + at[f], NEVER, end, CARDS, ends, ours); this.set(GUEST, t + at[GUEST], DONE, end, CARDS, [0.03, 0, 0.05], theirs);
  }

  /** Scarves over their heads, for as long as a goal like that is worth. big: every block that is theirs, from the goal where it happened round to the other one. Not big: only the ones nearest to it */
  private surge(side: number, t: number, x: number, big: boolean) {
    const near = x < 0 ? LEFT : RIGHT, last = side ? [GUEST] : big ? [near, FAR, LEFT + RIGHT - near] : [near], long = big ? 7.5 : 4.5; if (this.on === 'surge' && this.side === side && last.every((f) => this.show[f * 4 + 3] === SCARVES && this.show[f * 4 + 2] > t)) { for (const f of last) this.show[f * 4 + 2] = Math.max(this.show[f * 4 + 2], t + 5); return; }
    this.lower(t); this.on = 'surge'; this.side = side; last.forEach((f, i) => { const still = this.show[f * 4 + 3] > 0, from = Math.max(t + 0.8 + [0, 0.5, 1.9][i], still ? this.show[f * 4 + 2] + DOWN : 0), go = () => this.set(f, from, DONE, from + long, SCARVES, f === FAR ? [0, near === LEFT ? 0.03 : -0.03, 0.03] : [0.02, 0, 0.05]); if (still) this.next[f] = go; else go(); });
  }
  /** What happens in the match, t = now, late = these are the last minutes. A goal that puts them ahead that late, or after they had been behind, or that brings them back from two behind, or saves them a point at the very end, a close win, a shoot-out: that is all. Any goal ends what the others were showing, and the next kick-off ends everything */
  hear(e: Ev, S: Match, t: number, late: boolean) {
    if (e.e === 'goal') { const q = e.team, lead = S.score[q] - S.score[1 - q], low = this.low[q]; this.low[1 - q] = Math.min(this.low[1 - q], -lead); this.lower(t); if (lead === 1 ? late || low < 0 : lead === 0 && (late || low < -1)) this.surge(q, t, S.ball.x, lead === 1); }
    else if (e.e === 'sowin') this.surge(e.team, t, S.ball.x, true);
    else if (e.e === 'phase' && e.p === 'kickoff') { if (this.on === 'surge') this.lower(t); }
    else if (e.e === 'phase' && e.p === 'full') { const by = S.so && S.so.won >= 0 ? (S.so.won ? -1 : 1) : S.score[0] - S.score[1]; if (Math.abs(by) === 1) this.surge(by > 0 ? 0 : 1, t, S.ball.x, true); }
  }
  /** what a replay needs to know of the match it is taken from: a goal weighs as much in there */
  follow(m: Tifo) { this.calm(); this.low = [...m.low]; }
  /** Once a frame, t = now. tense = a goal is in the air, or a penalty: nobody holds a card in front of his eyes then */
  step(t: number, tense: boolean) {
    if (tense && this.on === 'start') { this.lower(t); this.on = ''; } if (!this.busy) return;
    for (const f of [FAR, LEFT, RIGHT, GUEST]) { const o = f * 4; if (!this.show[o + 3] || t <= this.show[o + 2] + DOWN) continue; this.show[o + 3] = 0; this.next[f]?.(); this.next[f] = undefined; } if (!this.busy) this.on = '';
  }
}
