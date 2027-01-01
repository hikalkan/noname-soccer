import { clamp, dampAngle } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { F } from './field.ts';
import { stride } from './gait.ts';
import { hypot } from './metric.ts';
import { refSpot } from './penalty.ts';
import type { Sim } from './sim.ts';
import type { Official, SetPiece } from './types.ts';

/** beside a wall: as far from the way to the post it leaves open, and from anybody else, metres */
const BESIDE = { WAY: 3.4, MEN: 1.2 };

export const newOfficial = (x: number, z: number): Official => ({ x, z, vx: 0, vz: 0, face: 0, clip: '', t: 0, ph: 0 });
/** 0 = referee, 1 = assistant on the far touchline (right half), 2 = assistant on the near touchline (left half) */
export function signal(o: Official, clip: string, face?: number) {
  if (o.clip === 'ref_card' && clip !== 'ref_drop') return;      // the card goes back into his pocket first, it does not vanish out of a raised hand. Only a dropped ball does not wait: for that one he is put next to it while the picture is dark
  o.clip = clip; o.t = 0; if (face !== undefined) o.face = face;
}

/** The referee's place at a free kick with a wall: level with it on its open side, where he sees ball, wall and goal and is in nobody's way. Whoever already stands there he leaves alone and goes further out */
export function wallSpot(S: Sim, s: SetPiece) {
  const w = s.wall!, ux = -Math.sin(w.a), uz = -Math.cos(w.a), l = hypot(S.goalX(s.team) - s.x, s.z), at = (w.x - s.x) * ux + (w.z - s.z) * uz, post = -Math.sign(s.z || 1) * F.GW, way = (post * ux * at) / (l + post * uz), out = Math.sign(way);
  const put = (o: number) => ({ x: s.x + ux * at - uz * o, z: s.z + uz * at + ux * o }); let o = way + out * BESIDE.WAY, q = put(o); while (S.ps.some((p) => !p.off && hypot(p.x - q.x, p.z - q.z) < BESIDE.MEN)) q = put((o += out * 0.4));
  return { ...q, face: Math.atan2(s.x - q.x, s.z - q.z) };
}

function run(o: Official, tx: number, tz: number, top: number, dt: number, S: Sim, faceBall: boolean) {
  const dx = tx - o.x, dz = tz - o.z, l = hypot(dx, dz), v = o.clip ? 0 : clamp((l - 0.35) * 1.5, 0, top), k = 1 - Math.exp(-dt * 4.5); o.vx += ((l > 0.1 ? (dx / l) * v : 0) - o.vx) * k; o.vz += ((l > 0.1 ? (dz / l) * v : 0) - o.vz) * k; o.x += o.vx * dt; o.z += o.vz * dt;
  const sp = hypot(o.vx, o.vz), b = S.ball; o.ph = (o.ph + (sp * dt) / stride(sp)) % 1; if (!o.clip) o.face = dampAngle(o.face, sp > 2.6 && !faceBall ? Math.atan2(o.vx, o.vz) : Math.atan2(b.x - o.x, b.z - o.z), 8, dt);
}
export function officials(S: Sim, dt: number) {
  const b = S.ball, [r, far, near] = S.refs; for (const o of S.refs) { o.t += dt; const hold = o.clip === 'ref_indirect' ? 6 : o.clip === 'ref_count' ? 9 : o.clip === 'ref_card' ? 3.2 : o.clip === 'ref_drop' ? 1.35 : o.clip.startsWith('flag') ? 1.9 : 1.5; if (o.clip && o.t > hold) o.clip = ''; }
  // the referee follows on a diagonal, never between the ball and where it is going
  const d = S.dir[b.owner?.team ?? b.lastTeam], v = hypot(b.vx, b.vz), ox = clamp(b.x - d * 8.5, -42, 42), oz = clamp(b.z * 0.55 + (b.z > 0 ? -7.5 : 7.5) * (Math.abs(b.z) < 5 ? -1 : 1) * (b.z > 0 ? 1 : 1), -27, 27);
  // beside a wall he stays where he is until somebody has met the ball: on his way to that diagonal he would run through the shot
  if (S.phase !== 'setpiece' && !(S.phase === 'play' && S.rules.direct === 'freekick')) S.refWaits = false; let tx = S.refWaits ? r.x : ox, tz = S.refWaits ? r.z : oz;
  if (!b.owner && v > 6) { const ux = b.vx / v, uz = b.vz / v, px = r.x - b.x, pz = r.z - b.z, al = px * ux + pz * uz, side = px * -uz + pz * ux; if (al > 0 && al < 14 && Math.abs(side) < 1.8) { tx = r.x - uz * (side >= 0 ? 3 : -3); tz = r.z + ux * (side >= 0 ? 3 : -3); } }
  // at a penalty he has one place and stays there; when the ball has been dealt with he leaves along his own side of the goal, never across the picture
  const k = S.pk; if (k) { const away = !S.so && S.phase !== 'goal' && k.t > 1, q = refSpot(k.end); run(r, away ? k.end * (F.HX - 12) : q.x, away ? k.end * 11 : q.z, 4.5, dt, S, true); }
  else run(r, tx, tz, 7.2, dt, S, S.refWaits);
  // assistants: level with the second last defender or the ball, whichever is nearer the goal line [6]
  for (const [o, s, z] of [[far, 1, -F.HZ - 1.1], [near, -1, F.HZ + 1.1]] as const) { const att = S.dir[0] === s ? 0 : 1, L = clamp(S.rules.line(att), 0, F.HX) * s; run(o, S.phase === 'kickoff' ? s * 0.5 : L, z, 8.2, dt, S, true); if (!o.clip) o.face = dampAngle(o.face, z < 0 ? 0 : Math.PI, 5, dt); }
}
