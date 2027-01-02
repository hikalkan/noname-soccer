import { hypot, smooth } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { F } from './field.ts';
import { duelOn, refSpot } from './penalty.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/** seconds from the end of one kick until the next one is set up */
export const NEXT = 2.7;
/** Who takes them first: the forwards, then the men from midfield, then the defenders, and the keeper after everybody else. It only orders them, nobody of them is any better at it */
const row = (p: Pl) => (p.idx >= 9 ? 3 : p.idx >= 5 ? 2 : p.idx ? 1 : 0);
/** kicks from the penalty mark [10]: five each, alternating, over as soon as it is decided, then sudden death */
export function soStep(S: Sim, dt: number, start = false) {
  if (start) {
    const R = S.rng, order = ([0, 1] as const).map((t) => S.mates(t).sort((a, b) => row(b) - row(a))) as [typeof S.ps, typeof S.ps], first = (R.chance(0.5) ? 0 : 1) as 0 | 1, n = Math.min(order[0].length, order[1].length);
    for (const o of order) o.length = n;      // after a red card the other side leaves a man out as well [10]
    S.so = { kicks: [[], []], first, turn: first, order, end: 1, stage: 'set', t: 0, won: -1, how: '', since: 0 }; S.meter = [0, 0]; S.lastMinute = false; S.emit({ e: 'shootout' }); place(S); return;
  }
  const so = S.so!, b = S.ball; so.t += dt;
  if (so.stage === 'set') { if (S.phase === 'play') { so.stage = 'flight'; so.t = 0; } return; }
  if (so.stage === 'flight') { const x = b.x * so.end, v = hypot(b.vx, b.vz); if (b.owner || (so.how === 'save' && so.t > so.since + 0.3) || (x > F.HX + 0.6 && !S.inGoal) || (so.t > 0.45 && !so.how && (b.vx * so.end < 0.5 || v < 1)) || (so.how === 'post' && so.t > so.since + 0.35 && b.vx * so.end < 0.5) || so.t > 2.4) soGoal(S, false); return; }
  if (so.stage !== 'after') return;
  // back on his feet the keeper has something to say about it as well
  const g = S.gk(1 - so.turn); if (g.state === 'move' && so.t > 0.25) S.setState(g, 'emote', so.how === 'goal' ? 'pound' : so.how === 'save' ? 'roar' : 'fistpump');
  if (so.t > NEXT) { if (so.won >= 0) { so.stage = 'over'; S.emit({ e: 'sowin', team: so.won as 0 | 1 }); S.setPhase('full'); } else { so.turn = (1 - so.turn) as 0 | 1; place(S); } }
}
/** one taker, one keeper, everybody else in the centre circle */
function place(S: Sim) {
  const so = S.so!, t = so.turn, o = (1 - t) as 0 | 1, e = so.end, n = so.kicks[t].length, taker = so.order[t][n % so.order[t].length], gk = S.gk(o); so.stage = 'set'; so.t = 0; so.how = ''; S.inGoal = false; S.dir = t === 0 ? [e, -e] : [-e, e]; S.people.clear();
  for (const p of S.ps) if (!p.off) { S.resetPl(p); const i = p.idx - 1, sd = p.team ? 1 : -1; if (!p.idx) { p.x = e * (F.HX - 1.2); p.z = -sd * (F.BOXZ + 1.5); } else { p.x = e * 1.2 + Math.abs(i - 4.5) * -0.12 * e; p.z = sd * (1.1 + i * 0.66); } p.face = e > 0 ? Math.PI / 2 : -Math.PI / 2; }
  gk.x = e * (F.HX - 0.12); gk.z = 0; gk.face = e > 0 ? -Math.PI / 2 : Math.PI / 2; const x = e * (F.HX - F.SPOT); taker.x = x - e * 2.9; taker.z = taker.left ? e * 1.1 : -e * 1.1; taker.face = Math.atan2(x - taker.x, -taker.z);
  S.putBall(x, 0); S.ball.lastTeam = t; S.rules.off = null; S.rules.second = null; S.set = { kind: 'penalty', team: t, x, z: 0, taker, ready: true, why: '', indirect: false, t: 0 }; if (S.cfg.human) { S.people.spot(t, taker, n); S.people.spot(o, gk, n); } else S.ctrl = taker; S.aiHold = S.rng.range(1.4, 2.2); Object.assign(S.refs[0], refSpot(e), { vx: 0, vz: 0, clip: '' }); duelOn(S, taker); S.setPhase('setpiece'); S.emit({ e: 'whistle', n: 1 });
}
/** a kick is over; is the shoot-out over too? */
export function soGoal(S: Sim, ok: boolean) {
  const so = S.so!; if (so.stage !== 'flight') return; const t = so.turn, k = S.pk!, by = k.taker, b = S.ball, K = so.kicks; K[t].push(ok); so.stage = 'after'; so.t = 0; const g = K.map((k) => k.filter(Boolean).length), left = K.map((k) => Math.max(0, 5 - k.length)); so.how = ok ? 'goal' : so.how || (b.y > F.GH - 0.1 && Math.abs(b.z) < F.GW + 0.6 ? 'over' : 'wide');
  if (K[0].length <= 5 && K[1].length <= 5) { if (g[0] > g[1] + left[1]) so.won = 0; else if (g[1] > g[0] + left[0]) so.won = 1; } if (so.won < 0 && K[0].length === K[1].length && K[0].length >= 5 && g[0] !== g[1]) so.won = g[0] > g[1] ? 0 : 1;
  S.emit({ e: 'so', team: t, by, gk: k.gk, ok, how: so.how, why: k.why, fine: k.fine, last: so.won >= 0 });
  if (by.state !== 'down') {
    // Turn through the side of the strike. Choose it once, before a rebound.
    const left = Math.abs(b.z) < 0.25 ? by.left : b.z * so.end < 0;
    const gesture = (so.won === t ? 'wings' : 'fistpump') + (left ? '_M' : '');
    S.setState(by, 'emote', ok ? gesture : 'handshead');
    by.wx = by.wz = 0;
    if (ok) by.aim = left ? Math.PI : 0; // the heading halfway round the turn, relative to the positive end
  }
}
/** After the net takes the shot, step round the side of the shot towards the
 * centre circle. Give a winner the space to break into a run. */
export function fromSpot(S: Sim, p: Pl) {
  const so = S.so!;
  if (so.stage !== 'after' || so.how !== 'goal' || p !== S.pk?.taker) return;
  const t = so.t, won = so.won === p.team, side = p.aim === 0 ? 1 : -1;
  const arc = smooth(0.12, 0.95, t) * Math.PI;
  const pace = smooth(0.12, 0.4, t) * (0.24 + (won ? 0.79 : 0.06) * smooth(0.66, 1.36, t));
  p.lookBall = t < 0.26;
  p.wx = so.end * pace * Math.cos(arc);
  p.wz = so.end * side * pace * Math.sin(arc);
}

/** past the first five every pair can end it */
export const sudden = (so: { kicks: boolean[][]; won: number }) => { const [a, b] = so.kicks.map((k) => k.length); return Math.max(a, b) > 5 || (so.won < 0 && a + b === 10); };
