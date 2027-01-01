import { clamp01, lerp, smooth } from '../core/math.ts';
import { F } from './field.ts';
import { duellists, need, snipers } from './rally.ts';
import type { Slot } from './shape.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/*
 * What the men without the ball make of the way the computer plays at the moment (styles.ts). shape.ts says which places there are and in which order they are filled, for everybody the same; here a computer's side
 * bends some of them by a few metres towards the football it wants to play, whatever club it is. No place is added or taken away, the men at home stay where they are, and nobody runs, sees or decides any better for it:
 * whoever stretches the pitch has nobody near him, whoever stands close has nobody on the wing. The plain way, every side somebody plays for and a rival on KOLAY have none of it. Metres, seconds.
 */
const SPACING = {
  /** ahead and not much time left: so much of it they leave out */ CALM: 0.6,
  /** counter attack, they have won the ball: a counter is all of this so long, and over by then; how much further up the wings go, and how far to the other side of the ball the striker does */ COUNTER: [5, 8], UP: 8, ACROSS: 16, /** a striker who has been left offside comes back to here, in front of the line */ BACK: 3,
  /** dribblers have it out on the wing, from here on and from there in full: how much further inside the others stand, and where the one who helps him stands, behind him and nearer to the line. Before that the wings are this near to the touchline */ OUT: [12.5, 18], ROOM: 4, BEHIND: 6.5, OUTSIDE: 6, LINE: 2.6,
  /** pressing, they have won it, not too near to the own goal: so long all of them stand close; the share of the way to the ball a man beside it and one on the wing come in */ SWARM: [3, 5], HIGH: [-14, 0], BESIDE: 0.25, INSIDE: 0.5,
  /** a siege, and they have it out on the wing near the goal: metres up the pitch to the arc in front of the area, and how far on the other side the man for the ball that drops out of it waits */ ARC: 28.5, DROP: 8,
};
/** how much of it there is left after so many seconds */
const fades = (since: number, [full, over]: number[]) => 1 - smooth(full, over, since);
/** an ordinary side: somebody plays for it, or it is a rival on KOLAY */
const plain = (S: Sim, t: 0 | 1) => !S.cpu(t) || (S.rival(t) && S.ease > 0);
/** how much of it they show at this score and minute */
const calm = (S: Sim, t: 0 | 1) => 1 - SPACING.CALM * Math.max(0, -need(S, t));
/** seconds since they have won the ball */
const held = (S: Sim, t: 0 | 1) => (S.had === t ? S.now - S.wonAt : 99);
/** how much of a counter is on, 0..1. From the same marks on as in rally.ts, and so are the others below */
const springs = (S: Sim, t: 0 | 1) => calm(S, t) * clamp01((S.sty(t).direct - 1.2) / 0.5) * fades(held(S, t), SPACING.COUNTER);

/** Bends the places `L` of a side. (u, z) = where the ball is or will be, x along the attack; line = the last line of the others */
export function spacing(S: Sim, t: 0 | 1, L: Slot[], u: number, z: number, line: number): Slot[] {
  if (plain(S, t)) return L;
  const s = S.tilt[t], much = calm(S, t), spring = springs(S, t), swarm = much * clamp01((S.sty(t).press - 1.25) / 0.25) * fades(held(S, t), SPACING.SWARM) * smooth(SPACING.HIGH[0], SPACING.HIGH[1], u);
  if (spring) stretch(L, spring, s, z, line);
  if (swarm) close(L, swarm, s, z);
  const duel = much * duellists(S, t), far = much * snipers(S, t);
  if (duel) isolate(L, duel, s, u, z);
  if (far) besiege(L, far, s, line);
  return L;
}
/** The counter: both wings go up to the last line at once. With the ball in the middle two of them cross as well: the striker who is further away from it pulls into the other channel, and where he stood the man from between the lines comes through. A side with two up there has somebody in that place already, there he only goes up */
function stretch(L: Slot[], k: number, s: number, z: number, line: number) {
  const up = (p: Slot, k: number) => { p.x = Math.max(p.x, lerp(p.x, Math.min(p.x + SPACING.UP, line - 1), k)); }, front = L.filter((p) => p.k === 'last'), link = L.find((p) => p.k === 'between'), mid = k * (1 - smooth(8, 17, Math.abs(z)));
  for (const p of L) if (p.k === 'wide') up(p, k);
  if (!front.length) return; const far = front.reduce((a, b) => (b.z * s < a.z * s ? b : a));
  if (link) { up(link, mid); if (front.length < 2) link.z = lerp(link.z, far.z, mid); }
  far.z = s * lerp(far.z * s, Math.min(far.z * s, z * s - SPACING.ACROSS), mid);
}
/** The line comes up to meet the counter. A striker it has left behind him looks up at once and comes back the shortest way, a few metres towards the ball like the man between the lines. Into the other channel he only goes when he is onside again: along the line he would be offside all the way */
export function comeBack(S: Sim, t: 0 | 1, men: Pl[], line: number) {
  if (plain(S, t) || !springs(S, t)) return;
  for (const p of men) { const s = S.slot[p.id]; if (s?.k !== 'last' || !S.rules.beyond(p)) continue; s.k = 'between'; s.x = (line - SPACING.BACK) * S.dir[t]; s.z = p.z; p.think = 0; }
}
/** One against one: as long as the ball is in the middle both wings stand on the touchline. Out there the man who has it gets that side to himself: one comes in behind him, all the others take their rivals further inside */
function isolate(L: Slot[], k: number, s: number, u: number, z: number) {
  const w = Math.abs(z), out = smooth(SPACING.OUT[0], SPACING.OUT[1], w), line = F.HZ - SPACING.LINE;
  for (const p of L) {
    if (p.k === 'wide' && p.z * s > 0) { p.x = lerp(p.x, u - SPACING.BEHIND, k * out); p.z = s * lerp(p.z * s, lerp(line, Math.min(w + SPACING.OUTSIDE, line), out), k); }
    else if (p.k === 'wide') p.z = lerp(p.z, -s * line, k * (1 - out));
    else if ((p.k === 'side' || p.k === 'between' || p.k === 'last') && p.z * s < w) p.z -= s * SPACING.ROOM * k * out;
  }
}
/** The ball has been won together, and it is played on together: the men beside it are there for a short pass, and the wings leave the line and come in. With the ball out on one of them the other one only half as far, there are enough in the middle then */
function close(L: Slot[], k: number, s: number, z: number) {
  const other = 1 - 0.5 * smooth(8, 17, Math.abs(z));
  for (const p of L) { const near = p.k === 'side' ? SPACING.BESIDE : p.k === 'wide' ? SPACING.INSIDE * (p.z * s < 0 ? other : 1) : 0; if (near) p.z = lerp(p.z, z, near * k); }
}
/** The siege: both posts are taken, but the third man does not go into the box. He waits in front of it for the ball that drops out, on the other side of the one who stands on the arc for the shot, and that comes before a man on the wing */
function besiege(L: Slot[], k: number, s: number, line: number) {
  const arc = L.find((p) => p.k === 'edge'), third = L.filter((p) => p.k === 'box')[2], x = Math.min(SPACING.ARC, line - 1); if (!arc || !third) return;
  arc.x = lerp(arc.x, x, k); arc.z = lerp(arc.z, 0, k);
  third.k = 'edge'; third.x = lerp(third.x, x, k); third.z = lerp(third.z, -s * SPACING.DROP, k);
  L.splice(L.indexOf(third), 1); L.splice(L.indexOf(arc) + 1, 0, third);
}
