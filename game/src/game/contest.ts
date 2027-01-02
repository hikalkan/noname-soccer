import { clamp, hypot, lerp, smooth } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { check } from './dribble.ts';
import { F } from './field.ts';
import { comes, waits } from './glove.ts';
import type { Sim } from './sim.ts';
import { BODY, byFoot, impact, inAir, REFLEX, wits, type Nod } from './strike.ts';
import type { Ball, Pl } from './types.ts';

/**
 * One ball and several men who strike at it in the same moment. Only one of them gets it, and it is settled before anybody moves in that step: nobody has it
 * for his place in the list. Whoever cannot reach the ball takes it from nobody; among the others counts who is there first, how cleanly he meets it, how
 * strong he is, and a bit of luck. The one who loses is not taken out of the air, he only meets nothing. A keeper who closes his hands on it in that step is one
 * of them. Seconds, metres.
 */
export const DUEL = {
  /** from the middle of the body to a ball that is met in the air, and how low and how high that is */ REACH: 1.15, LOW: 0.25, HIGH: 3,
  /** no further than a neck, a trunk or a leg stretches from where he meant to meet it */ STRETCH: 0.5,
  /** a forehead that would be there so much later still gets in the way of the first one, from as near as that. A boot in the air does not wait for it */ LATE: 0.09, NEAR: 1.8,
  /** unless it is no more than this behind, seconds: a cross flies hardly further meanwhile than it is wide, and his head is already next to it. A boot as far behind is still on its way up, for that one nobody waits */ ONCE: 0.02,
  /** he hangs in the air and still gets nearer, m/s */ DRIFT: 7.5,
  /** closer together than that they bump into each other */ TOUCH: 1.25,
  /** from the middle of a keeper to a ball in his gloves, at full stretch */ ARMS: 1.5,
  /** a ball that a rival has just knocked off his foot: two boots are at it, so no more than that share of the strike is his. Metres from where his boot goes at which nothing of it is left; below REFLEX.OWN he only gets air, from 0.17 m on: that is the ball and half a boot */ HALF: 0.5, BOOT: 0.3,
};
/** a strike at a ball that is on its way */
export interface Swing extends Nod { /** match time at which he made up his mind where to meet it */ planned?: number; /** a ball at his feet: where his boot will meet it when nobody else touches it, see `tracks` */ ex?: number; ez?: number; /** his leg has swung, and the ball was not there any more */ missed?: boolean }
interface Claim { p: Pl; k: Swing; /** until he has it, from the beginning of this step */ t: number; w: number }
/** a keeper's hands on their way to it: until they are there, as above, whether that is in this step, and how far from there the ball will be. `sure` = he holds it or turns it away, otherwise it only comes off them, or slips past */
interface Gloves { p: Pl; t: number; here: boolean; far: number; sure: boolean }

/** Seconds into this step until the ball is at a forehead that waits for it. Everybody else has timed his strike to the beginning of the step */
export const until = (S: Sim, p: Pl, k: Swing) => (k.near && !S.ball.owner ? clamp(impact(S.ball, p)?.t ?? 0, 0, (1 - S.spent) / 60) : 0);
/** Step by step while his leg swings at a ball he has at his feet. A swing is over before he can see that a rival's boot has sent the ball away: from then on his own boot goes where the ball would have been, and no storm comes of it */
export function tracks(S: Sim, p: Pl, k: Swing) {
  const b = S.ball; if (b.last === p) { const n = Math.max(0, Math.ceil((k.at - p.t) * 60 - 1e-6)), w = check(S, p, n / 60)[1]; k.ex = b.x + b.vx * w; k.ez = b.z + b.vz * w; }
  else if (k.ex !== undefined && k.cx === undefined) { k.cx = k.ex; k.cy = F.BALL; k.cz = k.ez; k.hot = false; }
}
/** How much of what happens is his own doing, 0..1. A head sees the ball come; a boot goes where it was meant to be when he made up his mind, and only a ball that was sent another way since then is a surprise.
 *  One that was knocked off his foot he still gets as far as it lies where his boot goes */
export function share(S: Sim, k: Swing, t: number) {
  if (k.cx === undefined) return 1; if (byFoot(k.kind) && !k.first) return DUEL.HALF * smooth(DUEL.BOOT, 0, astray(S.ball, k, t));
  return k.kind === 'header' || S.turnedAt > k.planned! ? wits(S.now - S.turnedAt + t + (k.lead ?? 0)) : 1;
}
/** from the middle of him to where he meets it */
export const front = (p: Pl, k: Swing): [number, number] => [(k.cx ?? 0) - (k.bx ?? p.x), (k.cz ?? 0) - (k.bz ?? p.z)];
/** metres from the ball as it is after `t` seconds to where he meant to meet it, and from his body to where it has to be for that */
const astray = (b: Ball, k: Swing, t: number) => (k.cx === undefined ? 0 : hypot(b.x + b.vx * t - k.cx, b.z + b.vz * t - k.cz!)), behind = (p: Pl, k: Swing) => (k.bx === undefined ? 0 : hypot(p.x - k.bx, p.z - k.bz!));
/** Would his boot or his forehead meet the ball as it is after `t` seconds, when he gets `near` metres nearer by then? A ball he has not seen at all is not where he swings, it can only come at his head */
export function gets(S: Sim, p: Pl, k: Swing, t = 0, near = 0): boolean {
  const b = S.ball, d = hypot(b.x + b.vx * t - p.x, b.z + b.vz * t - p.z) - near, y = b.y + b.vy * t, head = k.kind === 'header', [x, z] = front(p, k); if (share(S, k, t) < REFLEX.OWN && (!head || (b.vx - p.vx) * x + (b.vz - p.vz) * z >= 0)) return false;
  if (!inAir(k.kind) || k.own) return b.owner === p || (!b.owner && d <= BODY.REACH + 0.1);
  return !b.owner && d <= DUEL.REACH && y >= DUEL.LOW && y <= DUEL.HIGH && (b.last === p || b.lastTeam !== p.team || S.sinceKick >= 0.1) && astray(b, k, t) + (head ? Math.max(0, behind(p, k) - near) : Math.abs(y - (k.cy ?? y))) <= DUEL.STRETCH;
}

/** he lies in the air while he strikes */
const flat = (p: Pl, k: Swing) => k.kind === 'bicycle' || p.clip.startsWith('diveheader');
/** how high a ball is easiest to strike with it */
const easy = (p: Pl, k: Swing) => (k.kind === 'volley' || p.clip.startsWith('diveheader') ? 0.8 : inAir(k.kind) ? 1.8 : 0.2);
/** what counts for everybody: strength, skill, luck, who is there first and how far he has to stretch */
function worth(S: Sim, p: Pl, t: number, far: number, fine = false) {
  const side = S.who(p) ? lerp(0.3, -0.02, S.cfg.difficulty) : S.rival(p.team) ? S.hard * 0.1 : 0; return p.power * 0.8 + p.skill * 0.35 + S.rng.next() * 0.6 + (fine ? 0.35 : 0) + side - Math.min(0.15, t * 10) - far * 0.6;
}
function claim(S: Sim, { p, k, t }: Claim) {
  const b = S.ball, far = astray(b, k, t) + (inAir(k.kind) ? Math.max(0, behind(p, k) - DUEL.DRIFT * t) : Math.max(0, hypot(b.x - p.x, b.z - p.z) - 0.5));
  return worth(S, p, t, far, k.fine > 0) - Math.abs(b.y + b.vy * t - easy(p, k)) * 0.3 - (1 - share(S, k, t)) * 0.5;      // hands have no such trouble: any height is as good, and a ball he has not seen is none of theirs
}
/** the keeper who goes for it with his hands, what he sees and how far his arms get are his own rules (keeper.ts) */
function gloves(S: Sim, dt: number): Gloves | null {
  const b = S.ball, seen = S.now - S.turnedAt; for (const p of [S.gk(0), S.gk(1)]) {
    const s = p.save; if (p.off || p.state !== 'dive' || !s || s.done || s.out === 'miss') continue; const t = Math.max(0, p.t < s.hit ? s.hit - p.t : comes(b, s)[0]), x = b.x + b.vx * t, y = b.y + b.vy * t, z = b.z + b.vz * t; if (hypot(x - p.x, z - p.z) - DUEL.DRIFT * t > DUEL.ARMS || y > DUEL.HIGH) continue;
    const far = hypot(x - s.x, y - s.y, z - s.z); return { p, t, here: p.t + dt * p.clipRate >= s.hit && !waits(S, p, s, p.t + dt), far, sure: far <= DUEL.STRETCH && (wits(seen) >= 0.5 || (s.shot && seen >= p.t + dt / 2)) };
  } return null;
}
/** A keeper has thrown himself at a shot and will get to it. Would somebody who meets it at (x, z) in T seconds have his head at the gloves, or be there after them? His own men leave that one to him */
export function called(g: Pl, x: number, z: number, T: number): boolean {
  const s = g.save; return g.state === 'dive' && !!s?.shot && !s.done && s.out !== 'miss' && (T >= s.hit - g.t || hypot(x - s.x, z - s.z) < DUEL.TOUCH);
}
/** he does not get it. A rival at his side bumps him off balance, but whoever lies in the air comes down the way he went up */
function beaten(S: Sim, by: Claim, he: Claim) {
  const win = by.p, out = he.p, R = S.rng; he.k.done = true; if (win.team === out.team || S.phase !== 'play') return;
  const dx = out.x - win.x, dz = out.z - win.z, l = hypot(dx, dz) || 1, s = clamp(0.34 + (by.w - he.w) * 0.5 + R.next() * 0.14, 0.34, 0.8); if (l > DUEL.TOUCH) return;      // an arm's length apart: he comes too late, nobody bumps him
  const lies = flat(out, he.k), v = (1.6 + s * 2) * (lies ? 0.4 : 1); if (!lies) he.k.lost = s; out.vx += (dx / l) * v; out.vz += (dz / l) * v;
  S.clinch.heard(win, out); S.emit({ e: 'clash', p: win, on: out, s }); if (dx * Math.sin(out.face) + dz * Math.cos(out.face) > 0.5 * l && R.chance(0.2)) /* up on his back: shoulder to shoulder and face to face it is a fair jump */ S.rules.contact(win, out, { ball: false, speed: 5, behind: true, late: false, slide: false });
}
/** Who gets the loose ball in this step, when more than one could. When a keeper's hands close on it in the same step the one who gets it is returned: he has to make his step before the others, or the list would decide after all who is there first */
export function contest(S: Sim, dt: number): Pl | null {
  const b = S.ball; if (b.owner || S.phase !== 'play') return null; const now: Claim[] = [], soon: Claim[] = [];
  for (const p of S.ps) {
    const k: Swing | null = p.kick, at = p.t + dt * p.clipRate; if (p.off || p.state !== 'kick' || !k || k.done || k.at - at >= DUEL.LATE) continue;
    const t = at >= k.at ? until(S, p, k) : k.at - at; if (at >= k.at) { if (gets(S, p, k, t)) now.push({ p, k, t, w: 0 }); } else if (k.kind === 'header' && gets(S, p, k, t, DUEL.DRIFT * t)) soon.push({ p, k, t, w: 0 });
  }
  if (!now.length) return null; const g = gloves(S, dt), here = g?.here ? g : null, held = g?.sure ? g.t - dt : Infinity; if (now.length + soon.length + (here ? 1 : 0) < 2) return null; const best = (a: Claim[]) => { for (const c of a) c.w = claim(S, c); return a.reduce((m, c) => (c.w > m.w ? c : m)); }, first = best(now);
  if (here?.sure && (first.p.team === here.p.team /* he has called for it: his own men leave it to him */ || worth(S, here.p, here.t, here.far) > first.w)) { for (const c of now) c.k.done = true; return here.p; }      // out of his hands nobody has beaten anybody: they all come down with nothing
  const head = first.k.kind === 'header', up = inAir(first.k.kind) && !here ? soon.filter((c) => (head || c.t < DUEL.ONCE) && c.t < held /* later it is in the keeper's hands */ && c.p.team !== first.p.team && hypot(c.p.x - first.p.x, c.p.z - first.p.z) < DUEL.NEAR) : [], last = up.length ? best(up) : first;      // two foreheads, or a boot with a forehead right behind it, and one ball: the stronger, better timed jump gets it
  if (last.w > first.w) { for (const c of now) beaten(S, last, c); return null; } for (const c of head ? [...now, ...up] : now /* a forehead behind a boot stays where it is, and the strike may still come off it */) if (c !== first) beaten(S, first, c); return here && first.p;
}
