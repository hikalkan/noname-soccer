import * as THREE from 'three';
import { clamp01, damp, hypot, lerp, smooth } from '../core/math.ts';
import { F } from '../game/field.ts';
import type { Sim } from '../game/sim.ts';
import type { GuideState } from '../guides.ts';

/** seconds the simulation takes for one step, and into how many it cuts the way of a loose ball: the same here, or the two would drift apart */
const STEP = 1 / 60, CUT = 2;
/** where a ball in the air comes down, seconds until then and how high it still gets; clear = it stays on the pitch and away from the frame of the goal */
export interface Fall { x: number; z: number; left: number; top: number; clear: boolean }

/** The way of the ball as it is now, to the first blade of grass. It flies by the rules of the match itself, only nobody is there who could touch it */
export function fall(S: Sim, most = 6): Fall | null {
  const q = S.ghost(), h = STEP / CUT, n = most / h, R = F.BALL; if (q.y <= R + 0.02 && Math.abs(q.vy) <= 0.6) return null; let top = q.y, clear = true;
  for (let i = 1; i <= n; i++) {
    S.fly(q, h, false); const ax = Math.abs(q.x), az = Math.abs(q.z); if (q.y > top) top = q.y; if (ax > F.HX + R || az > F.HZ + R || (ax > F.HX - 0.4 && az < F.GW + 0.4 && q.y < F.GH + 0.4)) clear = false;
    if (q.y <= R) return { x: q.x, z: q.z, left: i * h, top, clear };
  }
  return null;
}

/**
 * A high ball and the place where it will touch the grass for the first time. High = over the bar on its way, what stays below that everybody can see for himself. Asked after every step it
 * knows one flight from the next: as long as nobody touches the ball the place stays where it is, and a ball that has bounced is no longer a high one, however far it jumps.
 */
export class Landing {
  private S: Sim | null = null; private tick = -1; private last: Fall | null = null; private high = false; private spot: Fall | null = null;
  /** null = nothing is coming down, or it is not for us to say where */
  at(S: Sim): Fall | null {
    if (S === this.S && S.tick === this.tick) return this.spot; const gone = (S.tick - this.tick) * STEP, was = S === this.S && gone < 0.2 /* or nobody has asked for a while */ ? this.last : null; this.S = S; this.tick = S.tick;
    const b = S.ball, f = (this.last = S.phase === 'play' && !b.owner && !b.shot && !b.wob && !S.pk && !S.so ? fall(S) : null); if (!f || this.caught(S, f)) { this.high = false; return (this.spot = null); }
    if (!was || hypot(f.x - was.x, f.z - was.z) > 0.25) this.high = f.top > F.GH && !(was && was.left <= gone + 1e-6 && S.sinceKick > gone);      // another flight. If the last one had just come to its end and no boot was near, this is the ball jumping off the grass
    return (this.spot = this.high && f.clear ? f : null);
  }
  /** a keeper is on his way to it and has it in his hands before it is down */
  private caught(S: Sim, f: Fall) { for (const t of [0, 1]) { const g = S.gk(t), s = g.save; if (s && !s.done && s.out === 'catch' && s.hit - g.t < f.left) return true; } return false; }
}

/** half the width of the piece of grass a mark is drawn on, metres */
const HALF = 0.95;
const FRAG = `varying vec2 vU; uniform vec3 uCol; uniform float uA, uR, uShape, uOpen;
  void main(){ vec2 p = vU * ${HALF.toFixed(2)}; float l = length(p), r = mix(l, (abs(p.x) + abs(p.y)) * .82, uShape), w = max(fwidth(r), .004), d = abs(r - uR);
    float c = p.x * p.x / max(l * l, 1e-5), four = 8. * c * (c - 1.) + 1. /* cos of four times the angle */, cut = mix(1., smoothstep(-.12, .12, four), uOpen);
    float line = smoothstep(.030 + w, .030 - w * .5, d) * cut, rim = smoothstep(.095 + w, .03, d) * cut, mid = smoothstep(.055 + w, .055 - w * .5, l) * (1. - uOpen), a = max(line, mid); gl_FragColor = vec4(mix(vec3(.004, .012, .006), uCol * 1.25, a), max(a, rim * .42) * uA);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
/** one small mark lying on the grass: a thin line with a breath of shade round it, so that it can be read on snow and chalk as well. Men stand in front of it, never behind */
class Mark {
  mesh: THREE.Mesh; a = 0; private u: Record<'uCol' | 'uA' | 'uR' | 'uShape' | 'uOpen', { value: any }>;
  constructor(scene: THREE.Scene, color: string, shape: 0 | 1, open: 0 | 1, r: number) {
    this.u = { uCol: { value: new THREE.Color(color) }, uA: { value: 0 }, uR: { value: r }, uShape: { value: shape }, uOpen: { value: open } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: FRAG }));
    this.mesh.position.y = 0.025; this.mesh.renderOrder = 3; this.mesh.visible = false; scene.add(this.mesh);
  }
  set(x: number, z: number, r?: number) { this.mesh.position.x = x; this.mesh.position.z = z; if (r !== undefined) this.u.uR.value = r; }
  /** comes softly and goes faster, `most` = how strong it gets */
  fade(on: boolean, dt: number, most: number) { const a = on ? damp(this.a, most, 10, dt) : damp(this.a, 0, 30, dt); this.show(on || a > 0.04 ? a : 0); }
  show(a: number) { this.a = a; this.u.uA.value = this.a; this.mesh.visible = this.a > 0; }
}

/** seconds the button has to mean the same man before he gets his mark */
const SURE = 0.18;
/** metres from the middle of a mark to its line. Two on one side are often promised the same man: then the second one's opens ROUND the first one's, with grass between the two */
const SIZE = 0.5, ROUND = 0.65;
/** where the actors are drawn, by the number of the man */
type Places = readonly { x: number; z: number }[];
/**
 * The two marks that look ahead: a small open ring under the man the change button would give, round and yellow for the first person, a diamond and blue for the second, as the rings they play in;
 * and a white one where a high ball comes down, which closes round the spot while it falls. They only look at the match, they never touch it, and one that is switched off is not even worked out.
 */
export class Pointers {
  private change: Mark[]; /** under whom the mark lies */ private men = [-1, -1]; /** whom the button would give now, and for how long already */ private wish = [-1, -1]; private since = [0, 0]; /** the side that took the last restart: the ball is theirs until somebody has it */ private restart = -1; private spot: Mark; private landing = new Landing();
  constructor(scene: THREE.Scene, colors: readonly string[]) { this.change = colors.map((c, i) => new Mark(scene, c, i ? 1 : 0, 1, SIZE)); this.spot = new Mark(scene, '#ffffff', 0, 0, 1); }
  /** A loose ball this side has to defend against: a rival was the last to touch it, or it has only come off one of ours, the gloves of our keeper say, and the rivals still had it before.
   *  What ours have played themselves, or lost control of, is still theirs: that is no defending */
  private lost(S: Sim, team: number) { return S.ball.lastTeam !== team || ((S.had < 0 ? this.restart : S.had) !== team && S.rules.off?.team !== team /* the side that has played it on purpose last */); }
  /** everything at once, for the loading screen, or nothing at all */
  all(on: boolean) { for (const m of [...this.change, this.spot]) m.show(on ? 1 : 0); this.wish.fill(-1); }
  /** open = the match is on the screen as it is being played: no pause, no panel, no close-up, no replay. Otherwise they are gone at once. seat = the only one of the two who sits here, -1 = everybody does */
  update(dt: number, S: Sim, at: Places, now: Readonly<GuideState>, open: boolean, seat = -1) {
    if (S.set) this.restart = S.set.team; if (!open) { if (this.spot.a || this.change[0].a || this.change[1].a) this.all(false); return; }
    for (const n of [0, 1]) {
      const m = this.change[n], c = now.change && (seat < 0 || n === seat) ? S.people.all[n] : undefined, id = c?.next?.id ?? -1;
      // Two who are equally good take turns from step to step. The mark waits until it is settled who it is, and goes out where it was before it comes up under somebody else: it never jumps to and fro.
      // Whom the button means is counted while a ball is still ours as well: when a rival gets it, somebody who has long been settled has his mark at once
      if (id !== this.wish[n]) { this.wish[n] = id; this.since[n] = 0; } else this.since[n] += dt; const on = !!c && id >= 0 && (!!S.ball.owner || this.lost(S, c.team)); if (!on && !m.a) continue;
      if (!m.a) { if (this.since[n] < SURE) continue; this.men[n] = id; } const a = at[this.men[n]], [one, two] = this.men;
      m.set(a.x, a.z, n && one === two ? lerp(SIZE, ROUND, clamp01(this.change[0].a / 0.4)) : SIZE); m.fade(on && id === this.men[n], dt, 0.85);
    }
    const f = now.land ? this.landing.at(S) : null, m = this.spot; if (!f) { if (m.a) m.fade(false, dt, 0); return; }
    if (hypot(f.x - m.mesh.position.x, f.z - m.mesh.position.z) > 0.25) m.show(0); /* somebody has sent it another way */ m.set(f.x, f.z, lerp(0.2, 0.72, smooth(0, 1.7, f.left))); m.fade(true, dt, lerp(0.9, 0.65, clamp01(f.left - 1.7)));
  }
}
