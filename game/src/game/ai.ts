import { clamp, clamp01, lerp, smooth } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { arrives, secondWave } from './arcrun.ts';
import { goesOn, venture, ventured } from './attackstyle.ts';
import { alone, bears, behind, blocked, breaking, cutSide, downTheLine, escapes, faith, finish, flank, flees, fleeting, getsOn, getsOut, goesFor, heads, lays, letsCome, lingers, longWay, meant, otherWing, pinch, relief, sends, served, service, surge, toTheLine, upfield, urge } from './choices.ts';
import { around, hides, idles } from './dribble.ts';
import { bite, FEINT, known } from './feint.ts';
import { F } from './field.ts';
import { atBack, marks } from './formation.ts';
import { dodge, letsBy, pick, waits } from './freekick.ts';
import { leaves } from './glance.ts';
import { goAround } from './goaround.ts';
import { keeper } from './keeper.ts';
import { RAID } from './lastcorner.ts';
import { hypot, wrapPi } from './metric.ts';
import { cuts, learn } from './pattern.ts';
import { choose } from './penalty.ts';
import { aims, keeps, look, mate, minds, notice, PRESSURE, squares, standsOff, turning, unaware } from './pressure.ts';
import { commit, counter, daring, duellists, early, gamble, hurry, joins, outlook, reach, second as distance, snipers, stand, taste, together, wave } from './rally.ts';
import { brake } from './rescue.ts';
import { aisle, moves, pull as cutBack } from './runs.ts';
import { assign, gapIn } from './shape.ts';
import { alarm, bolder, punish, shut, spent, straight } from './resist.ts';
import { leaning, RUB } from './shoulder.ts';
import { flinch, type Seen, shift, sight, watch } from './sight.ts';
import type { Sim } from './sim.ts';
import { ahead, BODY, HEEL } from './strike.ts';
import { away as turnsOut, onward, opens, outlet, returns, runsOn as upTheLane } from './switchplay.ts';
import { caution, comesOut, doubled, feels, grants, sooner, vacated } from './tactics.ts';
import { headsUp, inFront, rushes, shades, steps, TEAMWORK } from './teamwork.ts';
import type { Pl, SetKind } from './types.ts';

// ------------------------------------------------------------------ what everybody can see
/** how far a player is from being a nuisance to the ball, `b` = where it is as far as he knows */
export function chase(S: Sim, p: Pl, b: Runner = S.ball) { const o = S.ball.owner; return hypot(b.x + b.vx * 0.3 - p.x, b.z + b.vz * 0.3 - p.z) + (p.state === 'down' ? 9 : 0) + ((b.x - p.x) * S.dir[p.team] < 0 && o && o.team !== p.team ? 2.2 : 0); }
/** how well the men of this side defend, 0..1 */
const grade = (S: Sim, t: number) => (S.cpu(t) ? S.cfg.difficulty : S.cfg.human ? mate(S, t) : 0.62);
/** the ball at somebody's feet: a step in front of him */
const feet = (e: Runner): Runner => ({ x: e.x + e.vx * 0.1, z: e.z + e.vz * 0.1, vx: e.vx, vz: e.vz });
/** where p takes the ball to be: nobody leaves his job or takes one over for a turn he has not seen yet */
function carried(S: Sim, p: Pl): Runner { const o = S.ball.owner; return o && o.team !== p.team ? feet(sight(S, p, o, grade(S, p.team))) : S.ball; }
/** the man at the keyboard is in the way of the man with the ball: near him and on the goal side. Then it is his duel, otherwise somebody better placed goes */
function stands(S: Sim, c: Pl) { const o = S.ball.owner; if (!o || o.team === c.team) return true; const gx = -S.dir[c.team] * F.HX, L = hypot(gx - o.x, o.z) || 1, dx = c.x - o.x, dz = c.z - o.z; return hypot(dx, dz) < 4 && (dx * (gx - o.x) - dz * o.z) / L > -0.3; }
/** he is on his way to the loose ball, and not only the nearest man to it */
function goes(S: Sim, c: Pl) { const dx = c.tx - c.x, dz = c.tz - c.z, l = hypot(dx, dz); return l < 1.5 || (c.vx * dx + c.vz * dz) / l > 2.5; }
/** seconds before a side reacts to somebody else's kick */
export const react = (S: Sim, t: number) => (S.rival(t) ? lerp(0.56, 0.30, S.hard) + 0.2 * S.ease : 0.36);
/** ten times a second: the ball's path, who presses, who covers, who gets to a loose ball */
export function read(S: Sim) {
  const b = S.ball, P = S.pred; P.length = 0; const q = S.ghost(); for (let i = 0; i < 30; i++) { P.push(q.x, q.y, q.z); for (let k = 0; k < 3; k++) S.fly(q, 1 / 30, false); }
  // a high ball: where it comes down to the foreheads, and who could be there in time
  let hi = -1; for (let i = 1; i < 26; i++) if (P[i * 3 + 1] <= 2.2 && P[i * 3 - 2] > 2.2) { hi = i; break; } const hk = hi > 0 ? (P[hi * 3 - 2] - 2.2) / (P[hi * 3 - 2] - P[hi * 3 + 1]) : 1, hx = lerp(P[hi * 3 - 3], P[hi * 3], hk), hz = lerp(P[hi * 3 - 1], P[hi * 3 + 2], hk), hT = (hi - 1 + hk) * 0.1, top = [9, 9];      /* between two samples the ball travels up to 1.7 m: find the exact spot */ if (Math.abs(hx) > F.HX || Math.abs(hz) > F.HZ || b.owner) hi = -1;
  if (hi > 0) for (const p of S.ps) if (S.raid.plays(p) && !p.off && p.state !== 'down' && !(S.rules.flagged(p) && b.target !== p)) top[p.team] = Math.min(top[p.team], p.kick?.kind === 'header' && !p.kick.done ? 0 : S.eta(p, hx, hz, 0.35));
  for (const t of [0, 1] as const) {
    let p1: Pl | null = null, p2: Pl | null = null, c1 = 1e9, c2 = 1e9, own = 1e9, hero: Pl | null = null; for (const p of S.mates(t)) { if (!p.idx || p.state === 'down') continue; const me = S.who(p), c = me ? chase(S, p) : chase(S, p, carried(S, p)) - (S.press[t] === p ? 1.2 : 0) /* the first man stays the first man until another one is clearly nearer, they do not take turns */; if (me) { const k = c - 2.5 + (stands(S, p) ? 0 : 7 * S.aid); if (k < own) { own = k; hero = p; } continue; } if (c < c1) { c2 = c1; p2 = p1; c1 = c; p1 = p; } else if (c < c2) { c2 = c; p2 = p; } } if (own < c1) { p2 = p1; p1 = hero; } S.press[t] = p1; S.cover[t] = p2;      // the man at the keyboard goes first where he stands in the way, and behind him there is always somebody else
    if (S.tick % 10 < 5 || !S.sweep[t]) { const gx = -S.dir[t] * F.HX, L = hypot(gx - b.x, b.z) || 1, ux = (gx - b.x) / L, uz = -b.z / L; let bs = 1e9, w: Pl | null = null; for (const p of S.mates(t)) { if (p.role !== 'DF' || p === p1 || p === p2 || p.state === 'down' || S.who(p)) continue; const dx = p.x - b.x, dz = p.z - b.z, al = dx * ux + dz * uz, c = Math.abs(dx * uz - dz * ux) + Math.max(0, 5 - al) * 1.6 + Math.max(0, al - L + 4) - (S.sweep[t] === p ? 2.5 : 0); if (c < bs) { bs = c; w = p; } } S.sweep[t] = w; }      // the one who keeps the straight way to goal shut
    S.inter[t] = null; S.interT[t] = 9; if (b.owner) continue; const quick = react(S, t), lets = letsBy(S, t); let bs = 1e9;
    for (const p of S.mates(t)) {
      const late = t !== b.lastTeam || S.rescue.side === t /* where a ball goes that has come off his keeper he sees no sooner than the others */ ? Math.max(0, notice(S, p, quick) - S.sinceKick) : 0;
      p.up = false; if (lets || p.state === 'down' || (S.rules.flagged(p) && b.target !== p) || S.rules.second === p) continue; let cap = 1.42;
      if (hi > 0 && S.raid.plays(p)) { // up for it before it drops: with a rival about, in front of goal, or to get it away from his own
        const need = S.eta(p, hx, hz, 0.35) + late, dg = hypot(S.goalX(t) - hx, hz), own = hypot(-S.goalX(t) - hx, hz), me = S.who(p), want = me ? me.wants : ''; if (need < hT + 0.06 && (top[1 - t] < hT + 0.45 || (own < 26 && t !== b.lastTeam) || (dg < 15 && (!me || want === 'shoot')))) { p.up = true; p.tx = hx; p.tz = hz; const s = hT + need * 0.05 - (b.target === p ? 0.45 : 0); if (s < bs) { bs = s; S.inter[t] = p; S.interT[t] = hT; } continue; }
        if (me && dg < 17 && hT > 0.42) cap = 1.95;      // in front of goal he waits where he can still go either way; no button by then: a step back and he takes it down
      }
      for (let i = 0; i < 30; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], T = i * 0.1; if (i < 29 && (y > cap || Math.abs(x) > F.HX || Math.abs(z) > F.HZ || S.tooFar(p, x, z, T + 0.02 - late))) continue; const need = S.eta(p, x, z) + late; if (need > T + 0.02 && i < 29) continue; p.tx = clamp(x, -F.HX, F.HX); p.tz = clamp(z, -F.HZ, F.HZ); const s = T + need * 0.05 - (b.target === p ? 0.45 : 0) + (p.idx ? 0 : 0.25); if (s < bs) { bs = s; S.inter[t] = p; S.interT[t] = T; } break; }
    }
  }
}
/** run to a point, slower the closer it is */
export function go(p: Pl, x: number, z: number, near = 0.4, sprintAt = 7, calm = false) { const dx = x - p.x, dz = z - p.z, l = hypot(dx, dz); if (l < near) { p.wx = p.wz = 0; p.run = false; return; } const k = (calm ? lerp(0.24, 1, smooth(0.5, 7, l)) : Math.min(1, l / 1.6)) / l; p.wx = dx * k; p.wz = dz * k; p.run = l > sprintAt; }
/** nobody's ball and two men after it: the braver one goes to ground, if his boot can be there before it is at the other one's legs */
function fifty(S: Sim, p: Pl, sk: number) {
  const b = S.ball, q = S.inter[1 - p.team]; if (!q || !q.idx || b.y > 0.4 || p.cool > 0 || p.state !== 'move' || hypot(p.vx, p.vz) < 4.2 || hypot(b.vx, b.vz) > 9.5 || S.sinceKick < 0.25) return false;
  const x = b.x + b.vx * 0.22, z = b.z + b.vz * 0.22, a = hypot(x - p.x, z - p.z), c = hypot(x - q.x, z - q.z); if (a < 1.6 || a > 3.4 || c > a + 1.1 || c < a - 1.5) return false;
  const own = (p.x + S.dir[p.team] * F.HX) * S.dir[p.team] < 18 && Math.abs(p.z) < 20; return S.rng.chance((lerp(1.6, 4.6, S.cpu(p.team) ? S.hard : 0.35) * (p.yellow ? 0.6 : 1) * (own ? 0.5 : 1)) / 60) && lands(p, b, senses(S, p, q, sk), false, about(S, p, q, sk)).short < SLIDE.LATE;
}
/** somebody on the run: the man himself, or what is seen of him */
type Runner = Pick<Pl, 'x' | 'z' | 'vx' | 'vz'>;
/** shoulder to shoulder with a man who runs with the ball: level with him or a step in front, `lean` = weight on him, 0..1 */
export function ride(p: Pl, o: Runner, lean: number) {
  const v = hypot(o.vx, o.vz) || 1, ux = o.vx / v, uz = o.vz / v, dx = o.x - p.x, dz = o.z - p.z, f = dx * ux + dz * uz, l = hypot(dx - ux * f, dz - uz * f) || 1, [s, c] = leaning(lean * smooth(0.2, 0.5, l)), k = 1 - 0.4 * clamp01((-f - 0.35) / 0.7);
  p.wx = (ux * c + ((dx - ux * f) / l) * s) * k; p.wz = (uz * c + ((dz - uz * f) / l) * s) * k; p.run = v > 4 || f > 0; p.shuffle = false;
}
/** the two of them run the same way, side by side and no further than r apart: one of them only has to want it and they are shoulder to shoulder */
export function abreast(p: Pl, o: Runner, r: number) {
  const v = hypot(o.vx, o.vz), dx = p.x - o.x, dz = p.z - o.z; if (v < 4 || hypot(dx, dz) > r || p.vx * o.vx + p.vz * o.vz < 0.6 * v * hypot(p.vx, p.vz)) return false; const f = (dx * o.vx + dz * o.vz) / v; return f > -0.75 && f < 0.95 && hypot(p.vx, p.vz) > 3;
}
/** he goes where he wants to go and puts that much weight on the man at his side, 0..1 */
function lean(p: Pl, k: number) {
  const r = p.rub, m = hypot(p.wx, p.wz); if (m < 0.1) return; const ux = p.wx / m, uz = p.wz / m, f = r.x * ux + r.z * uz, l = hypot(r.x - ux * f, r.z - uz * f); if (l < 0.35) return; const [s, c] = leaning(k * smooth(0.35, 0.7, l)); p.wx = (ux * c + ((r.x - ux * f) / l) * s) * m; p.wz = (uz * c + ((r.z - uz * f) / l) * s) * m;
}
/** a shoulder with half a step of run-up: m between the two, how far one of them may be in front (cosine), and how often a second somebody goes for it who is as keen as can be */
export const SWING = { FROM: 1.1, TO: 1.42, LEVEL: 0.5, OFTEN: 2.5 };
/** half a step from q and level with him, as far as he sees: now and then he does not wait until they lean on each other, he throws his shoulder in with that step behind it. On KOLAY nobody does */
function swings(S: Sim, p: Pl, q: Pl, sk: number, keen: number) {
  const often = SWING.OFTEN * keen * (p.yellow ? 0.5 : 1) * (1 - S.ease); if (often <= 0) return;
  const e = sight(S, p, q, sk), dx = e.x - p.x, dz = e.z - p.z, d = hypot(dx, dz), level = Math.abs(dx * e.vx + dz * e.vz) < SWING.LEVEL * d * hypot(e.vx, e.vz);
  if (level && d > SWING.FROM && abreast(p, e, SWING.TO) && S.rng.chance(often / 60)) S.clinch.charge(p, q);
}
/** go and meet a ball that is on its way */
export function meet(S: Sim, p: Pl) {
  const b = S.ball, dx = p.tx - p.x, dz = p.tz - p.z, l = hypot(dx, dz), T = hypot(p.tx - b.x, p.tz - b.z) / Math.max(4, hypot(b.vx, b.vz)); if (l < (p.trap && p.trap.part !== 'foot' ? 0.05 : 0.3)) { p.wx = p.wz = 0; p.run = false; p.shuffle = true; return; }
  const k = Math.min(1, l / 0.9) / l; p.wx = dx * k; p.wz = dz * k; p.run = l > 1.0 && S.eta(p, p.tx, p.tz, 0.3) > T - 0.4; p.shuffle = !p.run && l < 1.6;
  if (T < 0.6 && l < 2.6 && !b.owner && S.pred[Math.min(29, Math.round(T * 10)) * 3 + 1] > 0.55) p.shuffle = true;      // a ball out of the air: he drops off with his eyes on it and his chest towards it
  // a race with a rival at his side: some weight on him, now and then the shoulder. What the man at the keyboard does he decides himself
  const r = p.rub, cpu = S.cpu(p.team), sk = cpu ? S.cfg.difficulty : 0.6;
  if (!r.foe && l > 1.6 && p.cool <= 0 && p.state === 'move' && !b.owner && !S.who(p)) { const q = S.clinch.rival(p); if (q) swings(S, p, q, sk, sk); }
  if (r.foe && r.press > 0.12 && l > 1 && !b.owner && !S.who(p)) { lean(p, lerp(0.15, 0.7, sk) * (cpu ? 1 - 0.5 * S.ease : 1)); if (r.t > 0.2 && l > 1.6 && p.cool <= 0 && S.rng.chance((lerp(0.2, 2.6, sk) * (p.yellow ? 0.6 : 1)) / 60)) S.clinch.charge(p, r.foe); }
}
/** he lets that ball come to him, see letsCome(): no faster to the place than he has to be there `T` seconds from now, the last steps with his face to it, and there he stands and waits for it */
function awaits(p: Pl, x: number, z: number, T: number) {
  const dx = x - p.x, dz = z - p.z, l = hypot(dx, dz); if (l < 0.3) { p.wx = p.wz = 0; p.run = false; p.shuffle = true; return; }
  const jog = 6 * p.speed, need = (1.15 * l) / Math.max(T, 0.1); p.run = need > jog; p.shuffle = need < 3.5 || l < 1; const k = clamp(need / (p.shuffle ? 4.3 : p.run ? 8.4 * p.speed : jog), 0.35, 1) / l; p.wx = dx * k; p.wz = dz * k;
}

// ------------------------------------------------------------------ choosing a team-mate
/** who is meant: direction first, then distance, an open lane only decides between two in the same direction */
export function passTarget(S: Sim, p: Pl, mx: number, mz: number, mode: 'pass' | 'through' | 'lob', want: number): Pl | null {
  const b = S.ball, aimed = hypot(mx, mz) > 0.2, a0 = aimed ? Math.atan2(mx, mz) : ahead(S, p), d = S.dir[p.team], foe = 1 - p.team, free = S.set && S.set.taker === p && (S.set.kind === 'throwin' || S.set.kind === 'goalkick' || S.set.kind === 'corner'); let best: Pl | null = null, bs = 1e9, alt: Pl | null = null, as = 1e9;
  for (const q of S.mates(p.team)) {
    if (q === p || q.state === 'down') continue; const lead = mode === 'through' ? 6 : 0, dx = q.x + q.vx * 0.3 + d * lead - p.x, dz = q.z + q.vz * 0.3 - p.z, D = hypot(dx, dz), D0 = hypot(q.x - p.x, q.z - p.z); if (D0 < 1.8 || D > 52) continue; const a = Math.abs(wrapPi(Math.atan2(dx, dz) - a0)); if (!q.idx && (!aimed || a > 0.5 || D > 42 || mode === 'through')) continue;      /* back to the keeper only when the arrow says so */
    let c = 4.5 * Math.pow(Math.max(0, a - 0.2), 2) * (aimed ? 1 : 0.5) + Math.pow((D0 - want) / (mode === 'lob' ? 13 : 17), 2) * 0.9; if (mode === 'pass') c += clamp(0.25 - S.cut(b.x, b.z, q.x + q.vx * 0.4, q.z + q.vz * 0.4, S.ground(b.x, b.z, q.x, q.z).v, foe), 0, 0.6) * (aimed ? 1.4 : 3); if (mode !== 'through') c -= Math.min(S.space(q.x, q.z, foe), 6) * 0.075;      /* two in the same direction: one means the free one */ if (mode === 'through') c += (q.role === 'DF' ? 0.4 : 0) - clamp((q.x - p.x) * d, -10, 14) * 0.02; if (!free && S.rules.beyond(q)) c += 3;
    const deep = (q.x - p.x) * d < -4 && q.x * d < -15; if (a > (aimed ? 1.2 : deep ? 1.6 : 2)) { if (!deep && a < 2.3 && c < as) { as = c; alt = q; } continue; }      /* nobody there: somebody beside it, but not further back in front of his own goal */ if (c < bs) { bs = c; best = q; }
  }
  return best ?? (mode === 'lob' ? null : alt);
}
export function crossTarget(S: Sim, p: Pl, mz: number): Pl | null {
  const gx = S.goalX(p.team); let best: Pl | null = null, bs = -1e9;
  for (const q of S.mates(p.team)) { if (q === p || !S.raid.plays(q)) continue; const dg = hypot(gx - q.x, q.z); if (dg > 21 || S.rules.beyond(q)) continue; const s = -dg * 0.12 + Math.min(4, S.space(q.x, q.z, 1 - p.team)) * 0.3 - Math.abs(mz * 5 - q.z) * (Math.abs(mz) > 0.3 ? 0.12 : 0.02) + (q.role === 'FW' ? 0.4 : 0); if (s > bs) { bs = s; best = q; } }
  return best;
}
export function bestPass(S: Sim, p: Pl): [Pl, number] | null {
  const b = S.ball, d = S.dir[p.team], foe = 1 - p.team; let best: Pl | null = null, bs = -1e9;
  for (const q of S.mates(p.team)) {
    if (q === p || !q.idx || q.state !== 'move' || S.rules.beyond(q)) continue; const dx = q.x - p.x, dd = hypot(dx, q.z - p.z); if (dd < 4 || dd > 34) continue; const a = b.owner === p ? Math.abs(wrapPi(Math.atan2(dx, q.z - p.z) - p.face)) : 0, turn = a > Math.PI - HEEL.CONE && dd < HEEL.FAR ? 0 : Math.max(0, a - 1.5), g = S.ground(b.x, b.z, q.x, q.z), x = q.x + q.vx * g.t * 0.6, z = q.z + q.vz * g.t * 0.6, m = S.cut(b.x, b.z, x, z, g.v, foe, 0.2 - turn / BODY.SPIN); if (m < 0.08 || (b.owner === p && blocked(S, p, x, z, turn / BODY.SPIN))) continue;      // behind him: a heel if he is near, otherwise he has to turn first and they see it
    const s = -turn * 0.2 + clamp01(0.55 + m * 1.2) * 1.6 + Math.min(6, S.space(q.x, q.z, foe)) * 0.15 + ((dx * d) / 14) * 1.6 - Math.abs(dd - 13) * 0.018 + (Math.abs(d * F.HX - q.x) < 24 ? 0.6 : 0) + taste(S, p, q) + returns(S, p, q) + vacated(S, p, q); if (s > bs) { bs = s; best = q; }
  }
  return best ? [best, bs] : null;
}

// ------------------------------------------------------------------ everybody's turn
export function think(S: Sim) {
  const play = S.phase === 'play', set = S.phase === 'setpiece' || S.phase === 'kickoff'; watch(S);
  if (play) { const o = S.ball.owner, t = o?.team ?? S.ball.lastTeam; if (o && o.team !== S.had) { S.had = o.team; S.wonAt = S.now; } if ((S.tick + t * 7) % 14 === 0 || S.sinceKick < 0.02 || S.now - S.wonAt < 0.02) assign(S, t as 0 | 1); } else S.had = -1;
  learn(S); secondWave(S); feels(S);
  for (const p of S.ps) {
    if (p.off) continue; p.think -= 1 / 60;
    if (S.so) { if (p !== S.ball.owner) { p.wx = p.wz = 0; p.lookBall = true; } continue; }
    if (!S.raid.plays(p)) { if (S.phase === 'half' || S.phase === 'full' || S.phase === 'goal' || S.phase === 'intro') { if (S.phase !== 'goal') p.wx = p.wz = 0; continue; } if (S.ball.owner === p && p.state === 'move' && play && S.who(p)) { p.shuffle = false; if ((S.tick & 1) === 0) keeper(S, p); continue; } if ((S.tick + p.id) % 2 === 0 && !waits(S, p)) keeper(S, p); continue; }
    if ((play || set) && S.who(p)) { if (S.set?.taker === p && !play) p.wx = p.wz = 0; S.plan[p.id].x = p.x; S.plan[p.id].z = p.z; continue; }      // the others reckon with him where he is, not where the computer had sent him before
    if (p.state !== 'move') continue; if (set && S.set?.taker === p) { p.wx = p.wz = 0; continue; }
    if (S.phase === 'kickoff' || (S.phase === 'setpiece' && S.set!.kind !== 'throwin')) { p.wx = p.wz = 0; p.lookBall = true; if (S.set?.kind === 'corner' && !S.corner.runs(p)) jostle(S, p); } else if (play || S.phase === 'dead' || S.phase === 'setpiece') { field(S, p, play); dodge(S, p); } else if (S.phase !== 'goal') p.wx = p.wz = 0;
  }
  const s = S.set; if (s?.ready && set && !s.taker.kick) { if (S.phaseT > (S.manned(s.team) ? 14 : S.aiHold)) aiSet(S, s.kind, s.taker); }
}
/** pushing and pulling while the corner is awaited */
function jostle(S: Sim, p: Pl) { const gx = S.goalX(S.set!.team); if (Math.abs(p.x - gx) > 16) return; const a = S.now * (1.6 + (p.idx % 5) * 0.3) + p.idx * 2.1; p.wx = Math.cos(a) * 0.34; p.wz = Math.sin(a * 1.3) * 0.34; p.run = false; p.shuffle = true; }
function aiSet(S: Sim, kind: SetKind, t: Pl) {
  const d = S.dir[t.team], R = S.rng, dg = hypot(S.goalX(t.team) - t.x, t.z), s = S.set!;
  if (kind === 'drop') return; if (kind === 'throwin') S.throwIn(t, 0, 0); else if (kind === 'corner') S.corner.serve(t); else if (kind === 'penalty') S.startKick(t, 'shot', choose(S), 0, 0, null);
  else if (kind === 'goalkick') { const q = bestPass(S, t); if (q && R.chance(0.45) && S.space(q[0].x, q[0].z, 1 - t.team) > 7) S.startKick(t, 'pass', 0.4, 0, 0, q[0]); else S.startKick(t, 'clear', R.range(0.5, 1), d, R.range(-0.5, 0.5), null); }
  else if (kind === 'freekick' && !s.indirect && dg < 30) { const [power, az] = pick(S, s); S.startKick(t, 'shot', power, 0, az, null); } else if (kind === 'freekick' && dg < 44 && !s.indirect) S.startKick(t, 'lob', 0.7, d, -t.z * 0.02, passTarget(S, t, d, -t.z * 0.02, 'lob', 26));
  else { const q = bestPass(S, t); S.startKick(t, 'pass', 0.3, -d, R.range(-0.5, 0.5), q?.[0] ?? S.nearest(t.team, t.x - d * 9, t.z + 4, 1)); }
}

function field(S: Sim, p: Pl, play: boolean) {
  const b = S.ball, o = b.owner, d = S.dir[p.team], foe = 1 - p.team, att = play && !o && S.rescue.side >= 0 ? p.team !== S.rescue.side /* a ball that has come off the keeper is not his side's yet */ : (o?.team ?? b.lastTeam) === p.team, cpu = S.cpu(p.team), sk = grade(S, p.team); p.lookBall = true; p.shuffle = false; if (o === p && play) { carry(S, p); return; }
  if (S.phase === 'dead' && S.set?.kind === 'throwin' && S.set.taker === p) { go(p, S.set.x, S.set.z + Math.sign(S.set.z) * 0.32, 0.15, 1); return; }
  if (play && !o && S.inter[p.team] === p && fifty(S, p, sk)) { S.slide(p); return; }
  const comes = play && !o ? letsCome(S, p) : null; if (comes) { awaits(p, comes.x, comes.z, comes.T); return; }      // the way out from between two of them has been played to him, and he stands free: he does not run back into them for it
  if (play && !o && (b.target === p || (S.inter[p.team] === p && !unaware(S, p, react(S, p.team)) && !(cpu && S.ease > 0 && b.target?.team === 0 && S.interT[1] > S.interT[0] + 0.4 * (1 - S.ease)) /* a pass he cannot cut out he lets arrive */ && !S.people.of(p.team).some(({ man }) => man.state === 'move' && S.etaBall(man) < S.interT[p.team] + 0.3 && goes(S, man))))) { meet(S, p); return; }
  const first = S.press[p.team] === p, theirs = play && o && !att; if (theirs && (first || helps(S, p, o)) && o.state !== 'hold' && o.state !== 'dive') { press(S, p, o, sk); return; }
  if (!first && p.pressT) { p.pressT = Math.min(0, p.pressT > 0 ? -leaves(S, p, sk) : p.pressT + 1 / 60); if (theirs && p.pressT) return; p.pressT = 0; }      // somebody else has taken his man over: until he has seen that he runs on the way he was going, or the two of them would turn in the same step
  if ((play && (S.rescue.runs(p) || S.corner.runs(p))) || S.raid.waits(p)) return;
  if (play && arrives(S, p)) return;      // one goal behind and the time runs out: he is the one who comes late for what is headed out
  const plan = S.plan[p.id]; if (p.think <= 0 && !(play && turning(S, p))) { p.think = 0.26 + S.rng.next() * 0.16; if (att && play) { offer(S, p, plan); commit(S, p, plan); goesOn(S, p, plan); } else guard(S, p, plan, att, S.manned(p.team) ? lerp(0.85, 0.62, S.ease) : sk); }
  const l = hypot(plan.x - p.x, plan.z - p.z), off = smooth(15, 34, hypot(b.x - p.x, b.z - p.z)) * (att && play ? 1 - due(S, p, plan) : 1); go(p, plan.x, plan.z, 0.7, play ? (plan.run ? lerp(1.5, 4, off) : att ? lerp(8, 13, off) : lerp(5.5, 10, off)) : 14, !plan.run); if (!play) p.run = false;
  if (play && !p.run && off > 0) { const k = lerp(1, 0.74, off); p.wx *= k; p.wz *= k; }      // far from the ball: a trot, eyes on the play, and the legs are fresh when it comes
  if (!att && o && squares(S, p, o, l)) p.shuffle = true;
  if (play && att && plan.run) goAround(S, p, plan);
}
/** 0..1: he runs beyond the far post and the ball comes down the wing, or is on its way there. However far off it is, his last metres belong to the run: at a trot the line that drops with the ball leaves him behind it. A rival of a person takes it easier, on every level */
function due(S: Sim, p: Pl, plan: { z: number; run: boolean }) {
  if (!plan.run || S.slot[p.id]?.k !== 'box' || S.rival(p.team)) return 0; const b = S.ball, to = !b.owner && b.target?.team === p.team ? b.target : null, x = to ? to.tx : b.x, z = to ? to.tz : b.z;
  return plan.z * Math.sign(z) < -F.GW ? smooth(8, 18, x * S.dir[p.team]) : 0;
}
/** the second man behind the one at the keyboard: he goes in when that one has been passed or is not there yet, on KOLAY as soon as he is near */
function helps(S: Sim, p: Pl, o: Pl) {
  const t = p.team; if (S.cover[t] !== p || !S.manned(t)) return false; const c = S.press[t], past = !!c && !!S.who(c) && ((c.x - o.x) * S.dir[t] > 0.6 || hypot(c.x - o.x, c.z - o.z) > 3.5);
  return hypot(o.x - p.x, o.z - p.z) < (past ? 20 * S.aid : 5 * S.ease);
}
/** close him down on the goal side, stand him up, and wait for the ball to leave his foot. Where the man is and which way he goes he only knows from what he sees (`e`) */
function press(S: Sim, p: Pl, o: Pl, sk: number) {
  const b = S.ball, R = S.rng, e = sight(S, p, o, sk), wx = p.wx, wz = p.wz, gx = -S.dir[p.team] * F.HX, dist = hypot(e.x - p.x, e.z - p.z) || 1, L = hypot(gx - e.x, e.z) || 1, ux = (gx - e.x) / L, uz = -e.z / L, side = ((p.x - e.x) * ux + (p.z - e.z) * uz) / dist, v = hypot(e.vx, e.vz), box = L < 21, sty = S.sty(p.team), cpu = S.cpu(p.team), haste = alarm(S, p.team, L, v), sure = Math.max(haste, straight(S, p.team, o, e)), bold = bolder(sk, sure), hard = cpu ? bolder(S.hard, sure, 1) : 0.4; p.pressT += 1 / 60;
  // wait: the rival stands off and lets him look up, less so near the goal, against a sprint, or once he dwells on the ball; the better the rival, the shorter. wise: this side has been dribbling a lot, so he stays on his feet and a step further away, until the trick is over. round: past the man, not through his back; the second man takes the other side of the pincers. sure: a quick attack, or a man who simply runs straight on: he makes up his mind sooner
  // dwells: that one has only stood there for a while, the better the rival the shorter it takes. Then nobody waits any longer, he goes round him to the ball
  const dwells = o.state === 'move' && idles(S, o) > lerp(1, 2.5, S.room), wise = known(S, o.team) * (1 - spent(S, o)), wait = cpu && !dwells ? standsOff(S, p.team, L, o.ownT, v) * (1 - shut(S, p.team, L, haste)) * (1 - 0.6 * together(S, p.team)) : 0, round = Math.sign((p.x - e.x) * uz - (p.z - e.z) * ux) * ((side < 0.25 ? 2.6 * wait : 0) + (S.press[p.team] === p ? 0 : 1.2));
  // sent the wrong way: the man is no longer where he takes him to be, or leaves him behind. Neither foot nor shoulder finds him then
  const bd = hypot(b.x - p.x, b.z - p.z), gone = Math.max(smooth(0.6, 1.2, hypot(o.x - e.x, o.z - e.z)), smooth(2, 5, ((b.x - p.x) * (o.vx - p.vx) + (b.z - p.z) * (o.vz - p.vz)) / (bd || 1)));
  const meek = wait * S.ease;    // he stands off to let him look up, not to spare him the shoulder: only on KOLAY that is gentle too
  if ((p.rub.foe === o && p.rub.press > 0.12 && v > 3) || abreast(p, e, lerp(1.1, 2.1, sk) - 0.6 * meek)) { // body to body, or half a step from it: he stays with him and leans, and waits for the moment the other one is open for the shoulder. On KOLAY it is hardly more than company
    const r = p.rub, open = hypot(b.x - o.x, b.z - o.z) > 0.9 || o.rub.poise < 0.6 || o.rub.lean < 0.2; ride(p, e, lerp(0.2, 0.9, sk) * (1 - 0.6 * meek) * (p.yellow ? 0.7 : 1)); shift(p, wx, wz, e.cut, sk); if (p.cool > 0 || o.ownT < 0.3 || o.state !== 'move') return; const last = L < 30 && side < 0 && !S.rules.cover(o) ? 0.2 : 1;
    if (r.foe !== o) { if (p.pressT > lerp(1, 0.3, sk)) swings(S, p, o, sk, bold * sty.press * last * (1 - gone)); return; } if (r.t < lerp(0.5, 0.16, sk)) return;
    // level with him it is the shoulder, from behind only a foot, and he thinks twice about that
    const level = Math.abs(r.x * Math.sin(o.face) + r.z * Math.cos(o.face)) < 0.75; if (R.chance(((level ? lerp(0.4, 5.5, bold) : lerp(0.2, 1.6, bold)) * sty.press * (open ? 1.5 : 0.6) * (o.juke > 0 ? 0.3 : 1) * (p.yellow ? 0.5 : 1) * last * (1 - meek * 0.7) * (1 - gone)) / 60)) S.tackle(p); return;
  }
  if (dwells && dist < 4) { const [x, z] = around(p, o, b); go(p, p.x + x * bd, p.z + z * bd, 0.5, 9); p.shuffle = dist < 2.2; if (S.legInWay(p, o) > 0.2) return; }
  else if (dist > 4 || side < 0.25) { const off = (dist > 5 ? 1.8 : 1.0) + wait * 2; go(p, e.x + e.vx * 0.36 + ux * off + uz * round, e.z + e.vz * 0.36 + uz * off - ux * round, 0.1, 1.6); const found = S.chain[o.team] > 0 && dist > 3 && L > 18 && o.ownT < 0.5 * (cpu ? 1 : 1 - S.aid) + grants(S, p.team); if (found || (sk < 0.5 && dist < 6 && side > 0 && wait < 0.3)) p.run = false; }      // found: a pass has just come to this man. The ball is quicker than anybody, it takes half a second to see who has to go now, and a moment longer when they play it slowly
  else { const gap = (box ? 1.2 : lerp(2.3, 1.5, sk)) + wait * 1.5 + (box ? 0.2 : 0.6) * wise; go(p, e.x + e.vx * 0.3 + ux * gap + uz * round, e.z + e.vz * 0.3 + uz * gap - ux * round, 0.12, 9); p.shuffle = v < 5.6; p.run = v > 3.8; }
  shift(p, wx, wz, e.cut, sk); flinch(p, o); if (p.cool > 0 || o.ownT < 0.5 || (o.state !== 'move' && !(o.state === 'kick' && o.t < 0))) return; const heavy = dwells || hypot(b.x - o.x, b.z - o.z) > 0.95, rate = lerp(0.30, 1.7, bold) * sty.press * (box ? 1.5 : 1) * (heavy ? 2.6 : 1) * (hides(S, o, p) > 0.5 ? 0.45 : 1) * (p.pressT > lerp(1.5, 0.45, bold) ? 1 : 0.3) * (cpu ? 0.75 + hard * 0.7 : 1);
  const wary = (p.yellow ? 0.45 : 1) * (side < 0 && L < 30 && !S.rules.cover(o) ? 0.15 : 1) * (1 - wait * 0.8) * (1 - 0.5 * wise) * (1 + punish(S, o)) * (1 - gone);      /* on a yellow card, the last man, or against a dribbler who can do it again at any moment: think twice. The moment to go in is when the trick is over */
  if (bd < 1.75 && o.juke <= 0) { if (R.chance((rate * wary) / 60)) S.tackle(p); } else if (dist > 1.4 && dist < 3.3 && side < 0.45 && v > 4.5 && (!box || R.chance(0.12)) && R.chance((lerp(0.6, 2.9, sk) * sty.press * wary * (cpu ? 1 : 0.5) * (side < -0.6 ? 0.25 : 1) * nerve(S, p, o, e, sk)) / 60)) S.slide(p);      // from right behind it is mostly a foul: he would rather catch up and use his shoulder
}
/** what a man on his feet knows about going to ground */
export const SLIDE = {
  /** m his boot stays short of the ball at somebody's foot: that much he can misjudge, the further the seldomer, and then he is too late. From there on he sees that it is out of his reach and stays on his feet. For a loose ball he only goes when he is there first, or as good as */ SHORT: 0.35, LATE: 0.05, /** m between a loose ball and the man who has it at his foot next */ HIS: 0.8, /** so far to the side away from him the other one keeps it, m; faster than that, m/s, he pushes it on with every other step: where it is still at his foot it will be that far in front of him, m */ HIDES: 0.12, SPRINT: 6.2, AHEAD: 0.85, /** nobody further away than that gets in his way, m */ ABOUT: 3,
  /** how readily he still goes down for a ball just out of his reach, 1 = as if it was there for him: the worst and the best judge of it */ BLUNT: 0.6, SHARP: 0.15,
  /** the same when only the legs of the other one are there and that one is through, with no more than so many others left behind him: that foul he takes, card or not */ TAKES: 0.7, COVER: 0, FAST: 6.5,
  /** the slide itself, as `slide` and `slideContact` in sim.ts have it: m/s he goes down with at least, and more than he runs; the boot in front of him, m, and how near to it the ball, a leg and a body have to come; seconds and m/s until it is over */ PACE: 9.2, PUSH: 2.2, BOOT: 0.85, BALL: 0.92, LEG: 0.74, BODY: 0.62, OUT: 0.62, SPENT: 2.5, /** cosine of the angle up to which he still turns to the ball for it */ TURN: 0.41,
  /** from the middle of him to a ball at somebody's foot that his boot gets to within a step: as he goes down, m, how fast the leg goes out, m/s, and all the way out (tools/slidefoot.ts measures it on the skeleton) */ FROM: 0.4, GROWS: 7, FULL: 1.45,
};
/** so far his leg gets `t` seconds after going down, m */
export const legOut = (t: number) => Math.min(SLIDE.FULL, SLIDE.FROM + SLIDE.GROWS * t);
/** The same at `o`, who has the ball at his foot and may be about to strike it, `swing` = seconds into that as the step begins, below 0 while he still gets round with it. As long as his leg has not set off it is a ball like any other.
 *  The nearer the strike, the more it is a body thrown in front of it: in the last two steps before it that counts for as much as with a ball that is on its way */
export const bootOut = (t: number, o: Pl, swing: number) => { const k = o.state === 'kick' ? o.kick : null; return k ? lerp(legOut(t), SLIDE.BOOT + SLIDE.BALL, clamp01(swing / Math.max(1 / 60, k.at - 2 / 60))) : legOut(t); };
/** What comes of it when he goes down for the ball `b` now: m his boot stays short of it, 0 = he gets it, and whose legs stop him before that. `q` has it at his foot (`held`) or may get to it first, `others` only stand in the way. He takes it that they all go on the way he sees them go */
function lands(p: Pl, b: Runner, q: Runner, held: boolean, others: Runner[] = []) {
  let { x, z } = p, { x: bx, z: bz, vx, vz } = b, T = 0.2; for (let i = 0; i < 3; i++) T = clamp(hypot(bx + vx * T - x, bz + vz * T - z) / 9.5, 0.08, 0.42);
  let ux = bx + vx * T - x, uz = bz + vz * T - z, w = Math.max(SLIDE.PACE, hypot(p.vx, p.vz) + SLIDE.PUSH), short = 1e9; const l = hypot(ux, uz) || 1, m = hypot(p.wx, p.wz); ux /= l; uz /= l; if (m > 0.2 && ux * p.wx + uz * p.wz < SLIDE.TURN * m) { ux = p.wx / m; uz = p.wz / m; }
  for (let i = 1; i < SLIDE.OUT * 60 && w > SLIDE.SPENT; i++) {
    const t = i / 60, ago = t - 1 / 60, fx = x + ux * SLIDE.BOOT, fz = z + uz * SLIDE.BOOT, boot = hypot(bx - fx, bz - fz) - SLIDE.BALL, left = held ? Math.max(boot, hypot(bx - x, bz - z) - legOut(t)) : boot; if (left < 0) return { short: 0, legs: null }; short = Math.min(short, left);
    const meets = (r: Runner, leg = true) => { const rx = r.x + r.vx * ago, rz = r.z + r.vz * ago; return (leg && hypot(rx - fx, rz - fz) < SLIDE.LEG) || hypot(rx - x, rz - z) < SLIDE.BODY; }, legs = meets(q, boot >= 0) ? q : others.find((r) => meets(r)); if (legs) return { short, legs };
    if (!held && hypot(q.x + q.vx * ago - bx, q.z + q.vz * ago - bz) < SLIDE.HIS) { held = true; vx = q.vx; vz = q.vz; }      // the other one is there first, and it goes with him
    w -= brake(t) / 60; x += (ux * w) / 60; z += (uz * w) / 60; bx += vx / 60; bz += vz / 60;
  }
  return { short, legs: null };
}
/** the same for a man with the ball at his foot: a step in front of him the way he runs, and on the foot away from p, everybody carries it like that. From behind that leaves the legs in between */
function robs(p: Pl, e: Seen, others?: Runner[]) {
  const v = hypot(e.vx, e.vz) || 1, ux = e.vx / v, uz = e.vz / v, far = v > SLIDE.SPRINT ? Math.max(e.ball, SLIDE.AHEAD) : e.ball, away = SLIDE.HIDES * clamp(((e.z - p.z) * ux - (e.x - p.x) * uz) / 0.8, -1, 1); return lands(p, { x: e.x + ux * far - uz * away, z: e.z + uz * far + ux * away, vx: e.vx, vz: e.vz }, e, true, others);
}
/** What does he get when he goes down now? 1 = the ball, -1 = the legs in front of it, 0 = grass. He only has what he sees (`e`) and takes it that the other one runs on like that */
export function slides(p: Pl, e: Seen): number { const c = robs(p, e); return !c.short ? 1 : c.legs ? -1 : 0; }
/** where p takes a rival to be before he goes down: what he sees of him, and a man at his shoulder he feels */
const senses = (S: Sim, p: Pl, r: Pl, sk: number): Runner => (p.rub.foe === r || hypot(r.x - p.x, r.z - p.z) < RUB.MEET ? r : sight(S, p, r, sk));
/** the rivals but q whom his boot could find on the way */
const about = (S: Sim, p: Pl, q: Pl, sk: number) => S.ps.filter((r) => r.team !== p.team && r !== q && !r.off && r.state !== 'down' && hypot(r.x - p.x, r.z - p.z) < SLIDE.ABOUT).map((r) => senses(S, p, r, sk));
/** 1 = the ball is there for him .. 0 = he sees that it is not, `short` = m his boot stays short of it */
const inReach = (short: number) => clamp01(1 - short / SLIDE.SHORT);
/** how readily he goes down for it, 0..1: for the ball always, for one just out of his reach seldom. Otherwise he stays on his feet and gets beside him */
function nerve(S: Sim, p: Pl, o: Pl, e: Seen, sk: number) {
  const c = robs(p, e, about(S, p, o, sk)); if (!c.short) return 1; const blind = lerp(SLIDE.BLUNT, SLIDE.SHARP, sk) * inReach(c.short), d = S.dir[o.team]; if (c.legs !== e || e.vx * d < SLIDE.FAST) return blind;
  const others = S.rules.cover(o) - ((p.x - o.x) * d > -1 ? 1 : 0); return others <= SLIDE.COVER ? Math.max(blind, SLIDE.TAKES) : blind;      // as long as he is level with that one he is one of them himself
}
/** without the ball: second man, markers, shape */
function guard(S: Sim, p: Pl, plan: { x: number; z: number; run: boolean }, att: boolean, sk: number) {
  const b = S.ball, o = b.owner, d = S.dir[p.team], gx = -d * F.HX, cpu = S.cpu(p.team), seen = !att && o ? sight(S, p, o, sk) : null, at = seen ? feet(seen) : b /* the shape goes along with what each of them has seen */; let [x, z] = S.anchor(p, at.x, at.z, att); plan.run = false;
  if (!att && o && p.role === 'MF') for (const { man: c } of S.people.of(p.team)) { // the man at the keyboard has left the back line to go for the ball: the nearest midfielder drops into the hole
    if (c.role !== 'DF') continue; const [cx, cz] = S.anchor(c, b.x, b.z, false); if (hypot(c.x - cx, c.z - cz) > 6) { let n = p, bd = 1e9; for (const q of S.mates(p.team)) if (q.role === 'MF' && q.state === 'move') { const k = hypot(q.x - cx, q.z - cz); if (k < bd) { bd = k; n = q; } } if (n === p) { x = lerp(x, cx, 0.85); z = lerp(z, cz, 0.85); plan.run = bd > 5; } }
  }
  const box = att ? 0 : minds(S, p.team); let tight = 0;      // 0..1: he has a man in front of his own goal to look after, and a cross may come, or is in the air already
  if (!att && (o || box) && marks(p, S.forms[p.team])) { // goal side of the closest runner in his zone
    let m: Pl | null = null, bd = atBack(p) ? 11 : 9; for (const q of S.mates(1 - p.team)) { if (q === o || !q.idx) continue; const k = hypot(q.x - x, q.z - z); if (k < bd && !S.ps.some((r) => r.team === p.team && r !== p && r.idx < p.idx && r.idx > 0 && hypot(S.plan[r.id].x - q.x, S.plan[r.id].z - q.z) < 3.2)) { bd = k; m = q; } }
    if (m) {
      const e = sight(S, p, m, sk, 0.07); p.think = Math.min(p.think, 0.14);   // he turns with him when he has seen him go, behind his back that is later. Half of the time between two such thoughts is over by then
      tight = box && box * smooth(22, 17, Math.abs(gx - m.x)) * smooth(17, 13, Math.abs(m.z)); const L = hypot(gx - e.x, e.z) || 1, w = wave(S, p.team), gap = lerp(lerp(5.2, 2.7, sk) * (1 - 0.45 * w), 1.1, tight), k = lerp(lerp(lerp(0.5, 0.74, sk), 0.9, w) /* the first man presses, so the others shut the ways out */, 0.95, tight);
      x = lerp(x, e.x + e.vx * 0.3 + ((gx - e.x) / L) * gap, k); z = lerp(z, e.z + e.vz * 0.3 + (-e.z / L) * gap, k); if (tight > 0.4) { plan.run = hypot(x - p.x, z - p.z) > 1.2; p.think = Math.min(p.think, 0.14); }      // that one runs, so he runs along
    }
  }
  if (seen && atBack(p) && Math.abs(gx - seen.x) < 62) { // nobody on the ball: give ground before it is played over them
    const free = clamp01((S.space(seen.x, seen.z, p.team) - 2.5) / 3); x -= d * free * (3.5 + (cpu ? 3.5 * S.ease : 0)) * (1 - tight) /* not away from his man in the box */;      /* slower legs defend deeper: room in midfield, none behind them */
  }
  const all = !att && o ? together(S, p.team) : 0, rush = seen ? rushes(S, p.team, seen) : 0 /* he sees him run at their goal */; if (!att && o) { x = stand(S, p, x); if (all > 0.4) plan.run = hypot(x - p.x, z - p.z) > 3; }      // when they go up to it as one nobody strolls
  const last = S.sweep[p.team] === p, second = S.cover[p.team] === p && p.post !== 'st', e = last || second ? seen : null;      // the two behind the first one have to see it as well
  if (e && last && Math.abs(gx - e.x) < 48) { const L = hypot(gx - e.x, e.z) || 1, k = clamp(Math.max(5.5, L * 0.36), 0, L - 5) / L, sx = e.x + e.vx * 0.45 + (gx - e.x) * k, sz = (e.z + e.vz * 0.45) * (1 - k); x = lerp(x, sx, L < 34 ? 0.9 : 0.45); z = lerp(z, sz, 0.9); plan.run = hypot(x - p.x, z - p.z) > 2.2; p.think = Math.min(p.think, 0.12); }
  else if (!att && o && S.had !== p.team && (S.now - S.wonAt < 3.2 || rush > 0.5) && (p.x - o.x) * d > -1 && p.post !== 'st') plan.run = hypot(x - p.x, z - p.z) > (tight > 0.4 ? 1.2 : 2.5);     // caught on the wrong side of the ball: sprint back
  if (e && o && second) { const L = hypot(gx - e.x, e.z) || 1, stuck = Math.abs(e.z) > F.HZ - 7 || (Math.sin(o.face) * d > 0.35 && e.vx * d > -1 /* nobody has his back to goal who is still seen running at it */) || e.ball > 1.2, gap = distance(S, p.team, stuck && L > 24 && S.sty(p.team).press * (cpu ? S.hard : 0.6) > 0.35 ? 2.1 : (cpu ? lerp(6, 3.4, lerp(S.hard, 1, alarm(S, p.team, L, hypot(e.vx, e.vz)))) /* a quick attack: he is there sooner when the first man is beaten */ + 1.5 * S.ease : 4.8 - 1.4 * S.aid) - 1.2 * known(S, o.team));      /* against the line, back to goal or a heavy touch: the second man goes in too */ x = e.x + e.vx * 0.3 + ((gx - e.x) / L) * gap; z = e.z + e.vz * 0.3 + (-e.z / L) * gap; const by = shades(S, p.team, e); if (by) { x += (-e.z / L) * by; z -= ((gx - e.x) / L) * by; } /* where the first man leaves him the way, not behind that one's back */ plan.run = hypot(x - p.x, z - p.z) > lerp(4, 1.5, Math.max(all, rush)); p.think = Math.min(p.think, 0.14); }
  plan.x = clamp(x, -F.HX + 1.5, F.HX - 1.5); plan.z = clamp(z, -F.HZ + 1.5, F.HZ - 1.5); if (seen && !last && !second && tight < 0.1) cuts(S, p, plan, seen, sk);      // they have come down this wing too often
  if (seen && !last && !second) steps(S, p, plan, seen, (q) => sight(S, p, q, sk, 0.07));      // the first man is at the ball: a way forward gets shut
  if (e) comesOut(S, p, plan, e, last);      // he runs at their goal and nobody is there: one of the two comes out to him
}
const AROUND: [number, number][] = [[0, 0], [2.6, 0], [-2.6, 0], [0, 3], [0, -3], [2.4, 3], [2.4, -3], [-2.4, 3], [-2.4, -3], [0, 5.5], [0, -5.5], [5.5, 3.5], [5.5, -3.5], [-5, 5], [-5, -5], [0, 8.5], [0, -8.5]];
/** the same for a striker with the last line at his back: along it, or a few metres off it to be seen */
const DROPS: [number, number][] = [[0, 0], [0, 3.5], [0, -3.5], [0, 7], [0, -7], [-3, 0], [-3, 4], [-3, -4], [-3, 8], [-3, -8], [-6.5, 0], [-6.5, 4], [-6.5, -4], [-6.5, 8], [-6.5, -8]];
/** The man for the ball back from the wing: from the ball, metres back and metres inside. Near enough that it is with him before the two defenders in front of him are */
const BEHIND: [number, number][] = [[7, 4], [9, 6], [6, 7], [4, 9], [7, 10], [3, 12]];
/** with the ball: do your job in the shape, and stand where the ball can actually reach you */
function offer(S: Sim, p: Pl, plan: { x: number; z: number; run: boolean }) {
  const b = S.ball, o = b.owner, w = moves(S, p.team), keen = w > 0.4, to = keen && !o && b.target?.team === p.team ? b.target : null, bx = to ? to.tx : b.x, bz = to ? to.tz : b.z, d = S.dir[p.team], foe = 1 - p.team, hx = o ? o.x + o.vx * 0.4 : bx, hz = o ? o.z + o.vz * 0.4 : bz;      // while a pass is on its way he already thinks of the next one: from where that will be played
  const line = S.rules.line(p.team), J = S.slot[p.id], on = (x: number) => d * Math.min(x * d, Math.max(line - 0.4, 0)), near = o || to ? S.space(hx, hz, foe) : 9, cpu = S.cpu(p.team), fast = S.had === p.team && S.now - S.wonAt < 4.5 * (cpu ? 1 - caution(S, p.team) : 1); plan.run = false;
  if (!J) { const [x, z] = S.anchor(p, b.x, b.z, true); plan.x = on(x); plan.z = z; return; }
  if (J.run) { plan.x = on(J.x); plan.z = J.z; plan.run = hypot(plan.x - p.x, plan.z - p.z) > (J.run.way === 'short' ? 3 : J.run.way === 'gap' || J.run.way === 'stretch' ? 1.2 : 0); p.think = Math.min(p.think, 0.12); return; }      // the line moves: he looks along it all the time
  if (J.k === 'box' && o && keen && J.x * d < 40 && Math.abs(hz) > 9) { const m = cutBack(S, [p], o, hx, hz, plan, 11); if (m) { plan.x = on(m.x); plan.z = m.z; plan.run = hypot(m.x - p.x, m.z - p.z) > 1.5; p.think = Math.min(p.think, 0.14); return; } }      // both posts are taken: the third one steps out of the shadow of his man, to where the ball gets to him along the grass
  if (J.k === 'box') { const far = o ? Math.abs(d * F.HX - o.x) > 17 : false, was = plan.z; let bs = -1; for (const z of [J.z, J.z - 1.7, J.z + 1.7]) { const s = Math.min(3, S.space(J.x, z, foe)) + (z === J.z ? 0.4 : 0) - Math.min(3, Math.abs(z - was)) * 0.15; if (s > bs) { bs = s; plan.z = z; } } plan.x = on(J.x - d * (far ? 4 : 0)); plan.run = true; return; }      // arrive with the cross, not before it, and a step away from his man
  if (J.k === 'last' && (fast || near > 7 || (line - hx * d) > 26)) { plan.z = gapIn(S, p.team, J.z, 7, p.z); plan.x = d * clamp(line - 0.35, 0, F.HX - 4); plan.run = fast || Math.abs(plan.x - p.x) > (keen && o && o.vx * d > 5.5 ? 2 : 5) /* the line runs away from him with the ball */; return; }      // on the shoulder of the last man, in the gap
  if (J.k === 'rest') { let m: Pl | null = null, bd = 13; for (const q of S.mates(foe)) { if (!q.idx || (q.role !== 'FW' && q.x * d > J.x * d + 8)) continue; const k = hypot(q.x - J.x, q.z - J.z); if (k < bd && !S.mates(p.team).some((r) => r !== p && S.slot[r.id]?.k === 'rest' && hypot(S.plan[r.id].x - q.x, S.plan[r.id].z - q.z) < 4)) { bd = k; m = q; } } plan.x = J.x; plan.z = J.z; if (m) { plan.x = lerp(J.x, m.x - d * 3, 0.65); plan.z = lerp(J.z, m.z, 0.65); } return; }
  // where the others are off to, and which way that is as seen from the ball as long as a pass gets there: the same for every place he looks at
  const others = S.ps.filter((q) => q.team === p.team && q !== p && q !== o && q.idx && !q.off).map((q) => { const { x, z } = S.plan[q.id], C = hypot(x - hx, z - hz); return { x, z, way: C < 27 && C > 3 ? Math.atan2(x - hx, z - hz) : null }; });
  const help = cpu ? 0 : S.aid, tight = near < 3 + 2.5 * help, pull = tight && (J.k === 'back' || J.k === 'side') ? 0.25 + 0.1 * help : 0, cx = lerp(J.x, hx, pull), cz = lerp(J.z, hz, pull), clear = 4 + 2 * help, pace = hypot(p.vx, p.vz), stay = 0.17, front = J.k === 'back' || J.k === 'edge' ? 0 : 2.6 * w /* what it is worth that he can be played forward to */; let bs = -1e9, X = J.x, Z = J.z;  const rate = (x: number, z: number, bonus: number) => {
    z = clamp(z, -F.HZ + 1.8, F.HZ - 1.8); x = clamp(on(x), -F.HX + 3, F.HX - 3); const D = hypot(x - hx, z - hz); if (D < 4.5) return; const f = 1 - 1.3 / D, a = Math.atan2(x - hx, z - hz), way = hypot(x - p.x, z - p.z) || 1; let s = bonus + Math.min(6, S.space(x, z, foe)) * 0.36 - hypot(x - cx, z - cz) * stay - way * 0.05 - Math.max(0, pace - ((x - p.x) * p.vx + (z - p.z) * p.vz) / way - 2) * 0.07 /* a turn costs time */ + (x * d) * 0.02;
    for (const c of others) { // room for everybody, and a direction of his own: of two men behind each other the arrow finds only one
      const e = hypot(c.x - x, c.z - z); if (e < 6.5) s -= (6.5 - e) * 0.34; if (D < 27 && c.way !== null) s -= Math.max(0, 0.7 - Math.abs(wrapPi(c.way - a))) * 2.2 * w;
    }
    const up = front * smooth(3, 7, (x - hx) * d) * smooth(11, 2, way) /* now, not in two seconds */; if (s + 0.45 * clear + up < bs) return;      // not even with nobody in the way
    if (D < 32) { const c = S.cut(bx, bz, lerp(bx, x, f), lerp(bz, z, f), 14 + D * 0.12, foe); s += clamp(c, -0.4, 0.45) * clear + (up && c > 0 ? up * smooth(1.2, 2, aisle(S, hx, hz, x, z, foe)) : 0); } if (s > bs) { bs = s; X = x; Z = z; }
  };
  rate(plan.x, plan.z, hypot(plan.x - cx, plan.z - cz) < 8 ? 1 : -1); for (const [x, z] of J.k === 'last' ? DROPS : keen ? AROUND : AROUND.slice(0, 11)) rate(cx + x * d, cz + z, 0);
  if (J.k === 'edge' && keen) for (const [x, z] of BEHIND) rate(hx - x * d, hz - z * Math.sign(hz), 0.4);
  plan.x = X; plan.z = Z; const l = hypot(X - p.x, Z - p.z), late = !!o && (o.vx * d > 5.5) && (X - p.x) * d > 2.5 && keen; plan.run = l > (J.k === 'edge' ? 2 : 3.5) && ((J.k === 'edge' && keen) /* he has to be there before the ball can come */ || late /* the ball is running away from him */ || (tight && (J.k === 'back' || J.k === 'side') && hypot(hx - p.x, hz - p.z) < 26) || (fast && (J.k === 'wide' || J.k === 'between' || J.k === 'edge' || l > 9)) || (J.k === 'wide' && l > 7));
}

/** a trick, but not for its own sake: when somebody comes at him the wrong way, and past the side he cannot get back to */
function outwits(S: Sim, p: Pl, who: Pl) {
  const d = S.dir[p.team]; let bx = 0, bz = 0, m: number = FEINT.SOLD; for (const [x, z] of [[d, 0], [d * 0.35, 1], [d * 0.35, -1]]) { if (z * p.z > 0 && Math.abs(p.z) > F.HZ - 6) continue; const w = bite(S, p, who, Math.atan2(x, z)); if (w > m) { m = w; bx = x; bz = z; } } return !!bx && S.skill(p, bx, bz);
}
/** at goal: placed when he has the time for it, otherwise the harder the further out */
function shoots(S: Sim, p: Pl, near: number, dg: number, sk: number) {
  const R = S.rng; S.startKick(p, 'shot', near > 1.7 && dg > 9 && dg < 21 && R.chance(0.2 + sk * 0.25) ? R.range(0.18, 0.4) : clamp(R.range(0.35, 0.8) + dg * 0.012 + (R.chance(0.12) ? 0.3 : 0), 0, 1), 0, 0, null);
}
/** the computer on the ball */
function carry(S: Sim, p: Pl) {
  const b = S.ball, d = S.dir[p.team], gx = d * F.HX, foe = 1 - p.team, dg = hypot(gx - p.x, p.z), R = S.rng, cpu = S.cpu(p.team), sk = cpu ? S.cfg.difficulty : 0.7, sty = S.sty(p.team), wise = known(S, p.team);
  // steering is continuous, decisions are not
  let ax = (gx - d * 4 - p.x) / Math.max(dg, 1), az = (-p.z / Math.max(dg, 1)) * (dg < 30 ? 1 : 0.25), near = 99, block = 99 /* the same, but only of those he has not left at his back */, hold = 0, who: Pl | null = null;
  if (Math.abs(p.z) > 14 && (gx - p.x) * d > 9) { const k = downTheLine(S, p, 6 / 5 - ((p.idx * 7 + Math.floor(S.now * 0.35)) % 10) / 5 - 0.1 - snipers(S, p.team)); ax = lerp(ax, d, k); az = lerp(az, clamp((Math.sign(p.z) * (F.HZ - 5) - p.z) * 0.1, -0.35, 0.35), k); }      // a winger's job: down the line, or inside when that is where the room is. What he would rather do changes from time to time, for everybody as often
  const line = toTheLine(S, p); if (line) [ax, az] = line;      // somebody comes late for the ball back: up to then he takes it to the goal line, and round whoever is in the way as ever
  let dare = 0;      // 0..1: a side of dribblers looks for the man who stands alone
  if (sty.flair > 1.2) { let m = 7; for (const q of S.ps) { const l = q.team === foe && !q.off && q.state !== 'down' ? hypot(q.x - p.x, q.z - p.z) : 9; if (l < m) { m = l; who = q; } } if (who) dare = alone(S, p, who) * Math.min(1, (sty.flair - 1) / 1.6) * (1 - 0.6 * wise); who = null; }
  const flee = flees(S, p, p.think <= 0); if (flee) [ax, az] = flee;      // he has it from somebody two of them were after, and they are after him now: away from them first
  for (const q of S.ps) { if (q.team !== foe || q.off || q.state === 'down') continue; const dx = q.x + q.vx * 0.25 - p.x, dz = q.z + q.vz * 0.25 - p.z, l = hypot(dx, dz) || 0.1; if (l < near) { near = l; who = q; } if (l < block && (q.x - p.x) * p.wx + (q.z - p.z) * p.wz > -0.35) block = l; if (q === p.rub.foe && p.rub.press > 0.2 && p.ownT > 0.3) { hold = lerp(0.1, 0.85, sk) * (cpu ? 1 - 0.6 * S.ease : 1); continue; }      /* he is at his shoulder already: hold against him instead of running away from him */ if (l > 6.5 || dx * d < -1.5) continue; const w = (1 - l / 6.5) * 1.75 * (1 - 0.6 * dare), side = Math.sign(ax * dz - az * dx) || 1; ax += (-dx / l) * w * 0.16; az += -Math.sign(dz || side) * w * 0.95; }
  if (dare && who && near > 2.2 && !flee) { const k = 0.5 * dare * duellists(S, p.team); ax = lerp(ax, (who.x - p.x) / near, k); az = lerp(az, (who.z - p.z) / near, k); }      // he does not wait for him, he goes at him
  const idea = venture(S, p, near, p.think <= 0), off = flee && (!idea || idea.kind === 'drive'); if (idea && !off && !(line && idea.kind === 'drive')) { ax = idea.x; az = idea.z; }      // something is on: from here on everybody can see what he is up to. Into the grass he runs where it leads away from them
  const pal = idea ? null : meant(S, p, dg); if (pal) { ax = pal.to.x - p.x; az = pal.to.z - p.z; }      // one of his own has the better strike: he turns to him while he gets the ball under control, not into the man in his way
  const run = counter(S, p), care =cpu ? caution(S, p.team) * smooth(1.5, 5.5, near) * (1 - 0.7 * run) : 0, easy = cpu ? S.ease : 0;      // somebody close, or an open counter: no time to be careful
  const round = opens(S, p); if (!off) az += 0.8 * round.side; if (Math.abs(p.z) > F.HZ - 3) az -= Math.sign(p.z) * 0.9; if (Math.abs(gx - p.x) < 6 && dg > 9) { ax *= 0.2; az = -Math.sign(p.z); }
  const apart = idea || pal || line || flee ? null : turnsOut(S, p); if (apart) [ax, az] = apart;      // shut in on the wing and nobody is on: away from them with it, and then he looks again
  const l = hypot(ax, az) || 1; p.wx = lerp(p.wx, ax / l, 0.12); p.wz = lerp(p.wz, az / l, 0.12); if (hold) lean(p, hold); p.run = (block > 2.6 + 6 * care || dg < 32 - 20 * care || (hold > 0 && hypot(p.vx, p.vz) > 4.5)) && p.ownT % 2 >= 0.8 * easy + 1.4 * care;      /* a man in his way: short steps, the ball close. With a man at his shoulder he runs on, and from one he has shaken off he runs away. Below ZOR he settles on the ball first and goes in bursts, on ORTA into open grass and not into people. With the two of them behind him there is nothing to settle for */ if (off) p.run ||= block > 2.6; else if (idea) p.run = idea.run; else if (pal) p.run = false; else if (line || round.runs) p.run ||= block > 2.6;
  if (p.cut !== 0) { const c = p.cut > 0 ? 1 : -1; p.cut -= c / 60; if (Math.abs(p.cut) < 1 / 50) p.cut = 0; const q = d * 0.35, L = hypot(q, 1); p.wx = q / L; p.wz = c / L; p.run = true; return; }
  if (idea && idea.kind !== 'drive') { // his mind is made up: no trick and no other ball meanwhile
    if (idea.now && idea.kind === 'duel') { if (p.trickCd < 0 && p.ownT > 0.4 && hypot(p.vx, p.vz) > 3.5) { ventured(S, idea); if (!outwits(S, p, idea.to!)) p.cut = cutSide(S, p, idea.to!) * 0.32; return; } }
    else if (idea.now) { if (idea.kind === 'shot') shoots(S, p, near, dg, sk); else if (idea.kick === 'pass') S.startKick(p, 'pass', 0.25, 0, 0, idea.to); else sends(S, p, idea.to!); ventured(S, idea); return; } if (idea.kind !== 'duel') return;
  }
  if (pal) { if (pal.now) S.startKick(p, 'pass', 0.3, 0, 0, pal.to); return; }      // still getting it under control, or now
  const lunge = who?.state === 'charge';      // somebody goes in for the ball: it takes him a moment to see it, and once that one has missed the way is open
  if (who && near < 2.4 && p.trickCd < 0 && p.ownT > 0.4 && hypot(p.vx, p.vz) > 3.5 && R.chance(lerp(0.002, 0.012, sk) * (lunge ? 2.5 : 1) * sty.flair * (1 + dare) * (1 - 0.6 * easy) * (1 - wise)) && (!lunge || who.t > 0.15) && outwits(S, p, who)) return;
  if (who && near < 2.5 && near > 1.0 && p.juke < -1.1 && hypot(p.vx, p.vz) > 4.5 && R.chance(lerp(0.01, 0.09, sk) * (1 - 0.6 * Math.max(easy, care)) * (1 - 0.5 * wise))) { p.cut = (Math.abs(p.z) > F.HZ - 7 ? -Math.sign(p.z) : cutSide(S, p, who)) * 0.32; return; }
  if (p.think > 0) return; const hot = pinch(S, p), two = doubled(S, p.team) /* two people together are after him */, soon = p.ownT < PRESSURE.SET ? hot * (1 - inFront(S, p)) : hot; p.think = lerp(0.34, 0.12, sk) + look(S, p.team) * (1 - Math.max(headsUp(S, p.team), TEAMWORK.EYES * two) * soon);      // he sees somebody come at him: the next look comes sooner. Not in front of their goal while he cannot strike it yet: there it would only be one pass more
  const clear = Math.max(S.lane(b.x, b.z, gx, 0, foe), outlook(S, p.team, b.x, b.z)), angle = Math.abs(gx - p.x) / dg, ready = aims(S, p, dg), wide = flank(S, p), ball = wide ? service(S, p) : null, lay = wide || idea?.kind === 'duel' ? null : lays(S, p, dg), trust = wide ? faith(S, p, ball, sty.shots) : lay ? 1 - 0.6 * lay.k : 1;      // out on the wing he looks up first: is anybody better off than he is? In front of goal he does it with somebody in the way
  if (dg < RAID.RANGE && S.raid.open(p) && R.chance(ready * clear * smooth(RAID.RANGE, RAID.SURE, dg))) { S.startKick(p, 'shot', clamp(0.3 + dg * 0.012 + R.range(-0.1, 0.1), 0, 1), 0, Math.sign(p.z || 1) * R.range(0.26, 0.5), null); return; }      // their keeper is still up at the other end: from far out, and nowhere near a post
  if (lay && R.chance(lay.k)) { if (!bears(S, p, lay)) S.startKick(p, 'pass', 0.3, 0, 0, lay.to); return; }      // one of his own plainly has the better strike: that is settled before he thinks of his own. When the ball has only just come it is one more touch first
  if (dg < reach(S, p.team) && angle > 0.30 && ready) { const xs = (cpu ? 1 + S.hard * 0.4 : 1) * (0.10 + smooth(33, 11, dg) * 0.9) * (0.35 + 0.65 * angle) * (0.25 + clear * 0.95) * (near < 2 ? 1.3 : 1) * ready * trust * daring(S, p.team, dg, clear); if (R.next() < xs * lerp(1.1, 1.9, sk) * sty.shots * (S.meter[p.team] >= 1 ? 1.8 : 1) * (1 + 0.4 * easy) || (dg < 11 && R.chance(0.75 * trust))) { shoots(S, p, near, dg, sk); return; } }
  const rush = surge(S, p), ends = finish(S, p, rush); if (ends && ready && !ball && dg < 25 && R.chance(ends * trust)) { shoots(S, p, near, dg, sk); return; }      // the end of a break: he strikes it before they are back
  const stays = wide && trust < 0.5 && lingers(S, p, ball);      // he does not believe in a strike of his own, and a moment later there is a better ball in it than this one: somebody comes from behind while they all run back
  if (ball && !stays && R.chance(urge(S, p, ball, near) * (1 - 0.8 * trust))) { S.startKick(p, ball.kind, ball.power, 0, 0, ball.to); return; }      // back along the grass, or a cross to the post where one of his own is there first
  const now = fleeting(S, p, dg) * trust; if (now && ready && R.chance(now * ready)) { shoots(S, p, near, dg, sk); return; }      // a real chance, nobody stands better, and in a moment they have closed it
  if (now > 0.2 && !ready && p.ownT < PRESSURE.SET) return;      // one more touch and he can strike it: up to there he does not give it away for one more pass
  if (stays) return;
  const cross = !wide && p.ownT > 0.4 ? early(S, p) : null; if (cross && R.chance(hurry(S, p.team))) { S.startKick(p, 'cross', 0.7, 0, 0, cross); return; }      // time runs out: into the middle from where he is
  if (idea?.kind === 'duel') return;      // he runs at somebody: nobody turns round then
  const calm =run > 0.4 || !keeps(S, p.team), away = goesFor(S, p, rush, hot, sty.direct);      // a break, and he has grass to run into: then nobody turns round, unless they are at him
  if (rush && p.ownT > 0.3 && calm && !wide && dg > 22 && R.chance(rush * Math.max(Math.min(0.9, 0.35 * Math.pow(sty.direct, 1.7)), 2.2 * hot))) { const q = upfield(S, p, sty.direct); if (q && !(q.kind === 'through' && returns(S, p, q.to, true))) { if (q.kind === 'pass') S.startKick(p, 'pass', 0.2, 0, 0, q.to); else sends(S, p, q.to); return; } }      // up the pitch first, before they are back
  const head = heads(S, p, dg) * (1 - 0.7 * Math.max(dare, run)); /* he wants to go past him, or away on a counter: then he looks for it less */ if (idea) { const next = off && !wide ? escapes(S, p, head, hot) : null; if (next) getsOut(S, p, next); return; }      // open grass, and nobody better off than he is: he takes it on, unless two of them have caught up with him once more
  if (p.ownT > 0.45 && calm && R.chance(0.2 * Math.pow(sty.direct, breaking(S, p.team) ? 1.6 : 1) * (1 - 0.7 * care) * (1 - 0.35 * easy) * gamble(S, p.team, run) * (1 - served(S, p)))) { const q = behind(S, p, sty.direct, R.chance(0.22)); if (q && !returns(S, p, q, true)) { sends(S, p, q); return; } }      // in behind for a runner. A side that plays on the counter looks for him before the others have sorted themselves out. Out of a crowd only when that is no gamble
  const on = onward(S, p, near); if (on) { S.startKick(p, on.kind, on.kind === 'lob' ? 0.5 : 0.2, 0, 0, on.to); return; }      // it has come back to him out of a crowd: on to the side where nobody is
  const exit = wide ? null : escapes(S, p, head, hot); if (exit && !(exit.kind === 'through' && returns(S, p, exit.to, true))) { getsOut(S, p, exit); return; }      // two of them have come for him: out of there, to where they were
  if (p.ownT > 0.5 && near > 1.7 && !ball && R.chance(0.6)) { const w = otherWing(S, p, near); if (w && R.chance(w.worth) && !upTheLane(S, p, near, w)) { S.startKick(p, 'lob', 0.5, 0, 0, w.to); return; } }      // they have all come over to this side: switch the play, unless the grass in front of him is his, or that one could only head it away
  const free = !wide && Math.max(run, rush) < 0.3 /* on a break nobody goes the long way round, whichever way they play */ ? outlet(S, p, near) : null; if (free) { S.startKick(p, 'pass', 0.2, 0, 0, free); return; }      // no way over there from here, and none forward: round the back
  const stuck = wide && !ball && Math.abs(gx - p.x) < 9 ? (cpu ? 1.2 - 0.6 * easy : 0.6) : 0;      // at the goal line and nobody in the middle: he turns back, and before he has run into the man in front of him. KOLAY only does it then
  const bp = bestPass(S, p), safe = (k: number) => (head && R.chance(head * k) ? relief(S, p, bp && bp[0], (q) => returns(S, p, q) + getsOn(S, p, q)) : null), runsOn = (q: Pl) => away > 0 && (q.x - p.x) * d < 3 && R.chance(away) /* a break and grass in front of him: for that one he does not turn round */;
  const deep = p.x * d < -28 /* here he hoofs it away with somebody at his feet, see below */, out = p.ownT > lerp(0.35, two && deep ? 0.1 /* so with two of them he has to see the safe ball with his first look, or he never does */ : 0.2, S.rival(p.team) ? hot : 0) /* a person is at him sooner than the computer */ ? safe(0.9 * hot) : null; if (out && !runsOn(out)) { S.startKick(p, 'pass', 0.2, 0, 0, out); return; }      // he sees him coming and does not wait until he is there
  if (bp) { const fwd = (bp[0].x - p.x) * d, soon = near - sooner(S, p.team) /* somebody runs at him flat out: he does not wait until that one is there */, need = (near < 1.8 ? 1.3 : soon < 3.4 ? 2.1 : 2.9) + (fwd < 3 && (p.x * d > 0 || run > 0.3 || away > 0.3) && near > 1.6 && !stuck ? (0.7 + 0.6 * away) * (1 - joins(S, p, bp[0])) /* on a counter not sideways or back, except to the man who comes up at a run */ : 0) + 0.9 * dare - stuck; if (p.ownT > (soon < 2.2 ? 0.3 : 0.75) && bp[1] > need && R.chance(soon < 2.6 ? 0.8 : 0.3)) { const q = safe(1) /* one more look: no gamble while somebody stands free. When he does not turn round for that one he takes it on himself, that is no reason to gamble either */, to = q && q !== bp[0] && runsOn(q) ? null : q ?? bp[0]; if (to) { S.startKick(p, 'pass', 0.2, 0, 0, to); return; } } }
  if (near < 1.6 && deep) { const far = head ? longWay(S, p) : null; if (far && R.chance(head)) S.startKick(p, 'lob', 0.5, 0, 0, far); else S.startKick(p, 'clear', R.range(0.4, 0.9), d, R.range(-0.8, 0.8), null); }      // away with it. With two people at him and somebody free further up it is meant for that one, if he sees him
}
