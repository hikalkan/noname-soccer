import { clamp, lerp, smooth } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { known } from './feint.ts';
import { duty } from './gait.ts';
import { hypot } from './metric.ts';
import { age, tempo } from './glance.ts';
import { RUB } from './shoulder.ts';
import type { Sim } from './sim.ts';
import type { Pl, Steps } from './types.ts';

/*
 * What a defender knows about the man with the ball. His eyes are on him all the time and in his mind he runs on with him: as long as that one keeps his way, the picture is
 * exact and nothing about closing him down is any slower. A change of way he sees only after it has happened, and until then he goes along with a run that is no longer there.
 * Then his weight has to come over: the faster he is and the further he has to turn, the longer it takes, longest on the wrong foot.
 * What he sees is what the legs of the other one have done, never what he wants to do next. One set of rules for both teams; the man at the keyboard has eyes of his own.
 */
export const SIGHT = {
  /** seconds until a change of way gets through to him, for the worst and for the best */ SLOW: 0.36, QUICK: 0.13,
  /** at a full run he sees later than on his toes: that much */ RUSH: 0.3, /** shoulder to shoulder he feels it: that much of the time is saved */ FELT: 0.4, /** and that much against a side that is known for its tricks: he waits for the next one */ WISE: 0.35,
  /** seconds until he starts back from somebody who is about to run into him */ FLINCH: 0.1,
  /** a change of way within so many seconds is one that surprises him */ LOOK: 0.15, /** m/s: he expects nobody to get any faster than that */ TOP: 8.6,
  /** seconds it takes the worst and the best to get their weight round when they have to go straight back */ HEAVY: 0.3, LIGHT: 0.16,
};
/** steps that are remembered, 0.8 s: longer than anybody needs to see anything */
const KEPT = 48;

/** a man on the move, the way somebody sees him */
export interface Seen { x: number; z: number; vx: number; vz: number; /** m/s by which his way has changed just now, 0 = he simply runs on */ cut: number; /** metres from him to the ball at his feet */ ball: number }

const blank = (): Steps => ({ at: new Float64Array(KEPT * 4), last: 0, n: 0 });
/** the way of the ball, step by step like that of a man */
const balls = new WeakMap<Sim, Steps>();
/** one step more of somebody, or of the ball */
function note(s: Steps, p: { x: number; z: number; vx: number; vz: number }) {
  const a = s.at; let i = s.last * 4;
  if (s.n && hypot(p.x - a[i], p.z - a[i + 1]) > 0.6) s.n = 0;      // nobody runs that far in a step: a restart has put him there
  s.last = (s.last + 1) % KEPT; s.n = Math.min(KEPT, s.n + 1); i = s.last * 4; a[i] = p.x; a[i + 1] = p.z; a[i + 2] = p.vx; a[i + 3] = p.vz;
}
/** once a step, before anybody thinks: where everybody is and how fast */
export function watch(S: Sim) {
  let b = balls.get(S); if (!b) balls.set(S, (b = blank())); note(b, S.ball); for (const p of S.ps) if (!p.off) note((p.steps ??= blank()), p);
}
/** one number of his from `ago` steps back, between two steps in between */
function past(s: Steps, ago: number, k: number) {
  const n = Math.min(ago, s.n - 1), i = Math.floor(n), at = (j: number) => s.at[((s.last - Math.min(j, s.n - 1) + KEPT) % KEPT) * 4 + k]; return lerp(at(i), at(i + 1), n - i);
}
/** seconds between what o does and what an ordinary man with his eyes on him knows of it. His own pace changes it, and that changes gradually: the picture never goes back in time */
const lag = (S: Sim, p: Pl, o: Pl, sk: number) => lerp(SIGHT.SLOW, SIGHT.QUICK, sk) * (1 + SIGHT.RUSH * smooth(4.5, 8, hypot(p.vx, p.vz))) * (1 - (p.rub.foe === o ? SIGHT.FELT * p.rub.press : 0)) * (1 - SIGHT.WISE * known(S, o.team));
/** the same for this very man, from where he stands and looks (glance.ts). A keeper has nothing else to look at */
const late = (S: Sim, p: Pl, o: Pl, sk: number) => (p.idx ? age(S, p, o, sk, lag(S, p, o, sk) * tempo(S, p)) : lag(S, p, o, sk));
/** where p takes o to be and which way he takes him to go: what he saw a moment ago, run on to now. Whoever is getting faster will be faster still, everybody knows that; whoever turns or stops is a surprise.
 *  `rest` = seconds he has let pass anyway because he only thinks about it now and then: they are part of the time he needs, nobody is late twice */
export function sight(S: Sim, p: Pl, o: Pl, sk: number, rest = 0): Seen {
  const s = o.steps, b = balls.get(S); if (!s?.n || !b) return { x: o.x, z: o.z, vx: o.vx, vz: o.vz, cut: 0, ball: hypot(S.ball.x - o.x, S.ball.z - o.z) };
  const T = Math.min(Math.max(0, late(S, p, o, sk) - rest), (s.n - 1) / 60), ago = T * 60, then = ago + SIGHT.LOOK * 60, vx = past(s, ago, 2), vz = past(s, ago, 3), ox = past(s, then, 2), oz = past(s, then, 3);
  const v = hypot(vx, vz), ux = v > 0.1 ? vx / v : 0, uz = v > 0.1 ? vz / v : 0, up = Math.max(0, v - Math.max(0, ox * ux + oz * uz)), more = clamp((up / SIGHT.LOOK) * T, 0, Math.max(0, SIGHT.TOP - v)), way = (v + more / 2) * T;
  return { x: past(s, ago, 0) + ux * way, z: past(s, ago, 1) + uz * way, vx: ux * (v + more), vz: uz * (v + more), cut: hypot(vx - ox - ux * up, vz - oz - uz * up), ball: hypot(past(b, ago, 0) - past(s, ago, 0), past(b, ago, 1) - past(s, ago, 1)) };
}
/** something big comes at him: that he sees long before he knows where the man is going, and pulls up. Without it whoever turns into a man who has not seen it yet would be run over, and lose the ball to nobody's foot */
export function flinch(p: Pl, o: Pl) {
  const s = o.steps; if (!s?.n) return; const T = Math.min(SIGHT.FLINCH, (s.n - 1) / 60), vx = past(s, T * 60, 2), vz = past(s, T * 60, 3), dx = past(s, T * 60, 0) + vx * T - p.x, dz = past(s, T * 60, 1) + vz * T - p.z, d = hypot(dx, dz) || 1;
  const c = ((p.vx - vx) * dx + (p.vz - vz) * dz) / d, at = (p.wx * dx + p.wz * dz) / d; if (c < 5 || at <= 0) return; const k = (at / d) * smooth(5, 8, c) * (1 - smooth(0.16, 0.32, (d - RUB.GAP) / c)); p.wx -= dx * k; p.wz -= dz * k;
}
/** he wanted to go (x, z) up to now. If the other one has surprised him and he is running the wrong way, his weight comes over first and his legs follow */
export function shift(p: Pl, x: number, z: number, cut: number, sk: number) {
  const v = hypot(p.vx, p.vz), m = hypot(p.wx, p.wz), wrong = v > 0.1 && m > 0.05 ? (1 - (p.vx * p.wx + p.vz * p.wz) / (v * m)) / 2 : 0, load = wrong * smooth(2.5, 7, v) * smooth(1, 3.5, cut); if (load < 0.01) return;
  const from = p.wx * p.vz > p.wz * p.vx ? 0.5 : 0, foot = (p.ph - from + 1) % 1 < duty(v) ? 0.6 : 1.3;      // to his left he pushes off with the right foot, and only while it is on the grass
  const k = 1 - Math.exp(-1 / 60 / (lerp(SIGHT.HEAVY, SIGHT.LIGHT, sk) * load * foot)); p.wx = lerp(x, p.wx, k); p.wz = lerp(z, p.wz, k);
}
