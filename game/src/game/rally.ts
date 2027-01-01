import { clamp, clamp01, hypot, lerp, smooth } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { alone } from './choices.ts';
import { F } from './field.ts';
import { aisle } from './runs.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/*
 * What a computer's side makes of its own football, of the score and of the clock: how high it stands, who goes along to the ball, how much it risks with it. All of it is a choice with a price.
 * Whoever goes forward leaves grass behind him, whoever drops back gives the others the ball. Nobody runs, shoots, tackles or sees any better for it, no button and no luck is looked at, and nobody
 * keeps the ball for the sake of the clock. Both sides and both ends go by the same rule; a side somebody plays for is left alone, there all of this is 0. Metres, seconds, minutes of the match.
 */
const RALLY = {
  /** the score begins to count, and counts in full; two goals behind it does so earlier. The same for extra time */ FROM: 62, FULL: 82, SOONER: 8, EXTRA: 95, LAST: 114,
  /** what a level score is worth against being behind: both would still like to win it */ LEVEL: 0.25,
  /** so far from their own goal the ball has to be before anybody goes up to it: from here on, and from there with everybody */ HIGH: 42, FREE: 58,
  /** metres the block goes up when they are behind, in a wave of pressing, and drops when they are ahead or wait for a counter */ CHASE: 4.5, WAVE: 5.5, DROP: 2, WAIT: 1.5,
  /** the wave after the ball has been lost: all of them for so long, over after that. Later on only when he is caught at the line or with his back to them */ TOGETHER: 3.5, OVER: 5,
  /** a second man who goes along stands this near to the man on the ball; one who is content with the score stands off by so much more */ JOIN: 2.2, COVER: 1.2,
  /** the men at home when their own side attacks: metres they come up behind it, or stay away */ REST: 9, HOME: 2, SQUEEZE: 3,
  /** the striker who stays up for the first ball after it has been won */ OUTLET: 6,
  /** a counter is over when it has not got there by then */ COUNTER: 6,
  /** what the man who comes up from behind is worth on it, in the coin of bestPass(), and how many stay behind the ball at least when he goes along */ ALONG: 0.6, STAY: 2,
  /** a careful rival (ORTA) who is not behind: so much of a wave he leaves out, so much of the wish to win a level match, and this share of COVER the second man stands off */ CALM: 0.3, CONTENT: 0.6, OFF: 0.5,
  /** metres to the goal between which a siege looks for a long shot against a person: nearer it is a chance like any other, from further out only a hope */ NEAR: 18, HOPE: 31,
};
/** What the way the computer plays at the moment is about, 0..1, read from the style both sides have (`Sim.sty`): the plain one has nothing of it, and a side somebody plays for goes by that person instead */
const trait = (S: Sim, t: number, v: number, from: number, full: number) => (S.manned(t) ? 0 : clamp01((v - from) / (full - from)));
/** they press together */ const hunters = (S: Sim, t: number) => trait(S, t, S.sty(t).press, 1.25, 1.5);
/** they live on the ball they have just won */ const springers = (S: Sim, t: number) => trait(S, t, S.sty(t).direct, 1.2, 1.7);
/** they shoot from far out */ export const snipers = (S: Sim, t: number) => trait(S, t, S.sty(t).shots, 1.25, 1.7);
/** they look for the man alone */ export const duellists = (S: Sim, t: number) => trait(S, t, S.sty(t).flair, 1.2, 2.6);
/** KOLAY: a rival that lets somebody play who is still looking for the buttons, whatever the score is */
const gentle = (S: Sim, t: number) => (S.rival(t) ? S.ease : 0);
/** ORTA: a careful rival who is not behind has no reason to hunt somebody for the ball, in the first minute as in the last. 0 = goes about it as always */
const patient = (S: Sim, t: number) => (S.rival(t) && S.score[t] >= S.score[1 - t] ? S.care : 0);

/** -1 = ahead and it is nearly over .. 0 = as always .. 1 = behind and the time runs out */
export function need(S: Sim, t: number): number {
  if (S.period < 2 || S.period > 4 || S.manned(t)) return 0; const lead = S.score[t] - S.score[1 - t];
  const late = S.period > 2 ? smooth(RALLY.EXTRA, RALLY.LAST, S.minute) : smooth(RALLY.FROM - (lead < -1 ? RALLY.SOONER : 0), RALLY.FULL, S.minute); if (lead > 0) return -late;
  return late * (lead ? 1 - 0.6 * gentle(S, t) : RALLY.LEVEL * (1 - gentle(S, t)) * (1 - RALLY.CONTENT * patient(S, t)));
}
const behind = (S: Sim, t: number) => Math.max(0, need(S, t)), ahead = (S: Sim, t: number) => Math.max(0, -need(S, t));

// ------------------------------------------------------------------ without the ball
/** 0 = the ball is too near to their own goal to go up to it .. 1 = far enough away */
const high = (S: Sim, t: number, o: Pl) => smooth(RALLY.HIGH, RALLY.FREE, F.HX + o.x * S.dir[t]);
/** Pressing as one, 0..1. It comes in waves: right after they have lost it, or when the man on the ball has nowhere to go. Whoever plays through it has the grass behind them */
export function wave(S: Sim, t: number): number {
  const o = S.ball.owner, k = hunters(S, t) * (1 - gentle(S, t)) * (1 - RALLY.CALM * patient(S, t)); if (!k || !o?.idx || o.team === t) return 0;
  const caught = Math.abs(o.z) > F.HZ - 7 || Math.sin(o.face) * S.dir[t] > 0.35; return k * high(S, t, o) * (caught ? 1 : 1 - smooth(RALLY.TOGETHER, RALLY.OVER, S.now - S.wonAt));
}
/** how much of a side goes along when the first man goes for the ball, 0..1: in a wave, or because time runs out. Only far from their own goal */
export function together(S: Sim, t: number): number {
  const o = S.ball.owner; return o?.idx && o.team !== t ? Math.max(wave(S, t), 0.7 * behind(S, t) * (1 - gentle(S, t)) * high(S, t, o)) : 0;
}
/** where he stands up the pitch while the others have it, `x` = where the shape would have him */
export function stand(S: Sim, p: Pl, x: number): number {
  const o = S.ball.owner, t = p.team, d = S.dir[t]; if (!o || S.manned(t)) return x; const u = x * d, ball = o.x * d, content = ahead(S, t), wait = springers(S, t) * (1 - gentle(S, t));
  if (p.post === 'st') { // one of them stays where the first ball finds him, onside and with somebody at his back
    const stay = RALLY.OUTLET * Math.max(wait, 0.6 * content); if (stay && S.ps.every((q) => q.team !== t || q.post !== 'st' || q.off || q.fx <= p.fx)) return d * Math.max(u, Math.min(u + stay, S.rules.line(t) - 1));
  }
  const up = high(S, t, o) * Math.max(RALLY.WAVE * wave(S, t), RALLY.CHASE * behind(S, t) * (1 - gentle(S, t))); if (up) return d * Math.max(u, Math.min(u + up, ball - (p.role === 'DF' ? 6 : 1.5)));
  return d * (u - Math.max(RALLY.DROP * content, RALLY.WAIT * wait) * smooth(30, 50, F.HX + ball));
}
/** how far from the man on the ball the second one stands, `gap` = as always */
export const second = (S: Sim, t: number, gap: number) => Math.min(gap, lerp(gap, RALLY.JOIN, together(S, t))) + RALLY.COVER * Math.max(ahead(S, t), RALLY.OFF * patient(S, t));

// ------------------------------------------------------------------ with the ball
/** How open a counter is, 0..1: they have only just won it, there is grass in front of them and hardly more of the others behind the ball than men who come along */
export function open(S: Sim, p: Pl): number {
  const t = p.team, since = S.now - S.wonAt, d = S.dir[t], u = p.x * d; if (S.had !== t || since > RALLY.COUNTER || u > 28) return 0;
  let own = 1, foes = 0; for (const q of S.ps) { if (!q.idx || q.off || q === p || q.state === 'down') continue; const x = q.x * d - u; if (q.team !== t) { if (x > 0) foes++; } else if (x > -7) own++; }
  return clamp01((own + 2.5 - foes) / 2) * smooth(7, 4, foes) * (1 - smooth(4, RALLY.COUNTER, since));
}
/** how much he makes of it, 0..1: there are times when they live on it, and nobody who is ahead lets it go */
export const counter =(S: Sim, p: Pl) => { const k = Math.max(springers(S, p.team), ahead(S, p.team)); return k && k * open(S, p) * (1 - 0.5 * gentle(S, p.team)); };
/** A man of his own who comes up from behind him at a run, 0..1: a clear way to him, grass in front of him, and the rival who has come out to the man on the ball is out of it. For a side that is ahead: its counter goes on through him instead of ending in that rival's legs */
export function joins(S: Sim, p: Pl, q: Pl): number {
  const t = p.team, d = S.dir[t], foe = 1 - t, content = ahead(S, t), u = (q.x - p.x) * d, v = q.vx * d; if (!content || u < -12 || u > 4 || v < 3) return 0; const k = smooth(0.1, 0.5, open(S, p)); if (!k) return 0;
  return content * k * (1 - 0.5 * gentle(S, t)) * smooth(3, 5.5, v) * smooth(-12, -8, u) * smooth(4, 2, u) * smooth(5, 3.2, S.space(p.x, p.z, foe)) * smooth(3, 6, S.space(q.x + d * 4, q.z, foe)) * smooth(1.2, 2.2, aisle(S, p.x, p.z, q.x, q.z, foe));
}
/** He is that man: of those beside and behind the ball the nearest one. He only goes along when more of his own stay behind it than the others have left up there, and with two goals in hand nobody does */
function follows(S: Sim, p: Pl): boolean {
  const t = p.team, d = S.dir[t], o = S.ball.owner ?? S.ball.target; if (!o || o === p || o.team !== t || S.score[t] - S.score[1 - t] !== 1 || ahead(S, t) * (1 - gentle(S, t)) * open(S, o) < 0.25) return false;
  const u = o.x * d, trails = (q: Pl) => { const k = S.slot[q.id]?.k; return (k === 'side' || k === 'back') && q.state === 'move' && q.x * d < u + 1; }, far = (q: Pl) => hypot(q.x - o.x, q.z - o.z); if (!trails(p)) return false; const l = far(p); let own = 0, foes = 0;
  for (const q of S.ps) {
    if (!q.idx || q.off || q === p || q === o) continue; const mine = q.team === t; if (mine && trails(q) && far(q) < l) return false;
    if (q.x * d < u - 5 && (!mine || q.state !== 'down')) { if (mine) own++; else foes++; }
  }
  return own >= Math.max(RALLY.STAY, foes + 1);
}
/** how much sooner or later than usual he looks for the ball in behind, 1 = as always. `run` = counter() */
export const gamble = (S: Sim, t: number, run: number) => (1 + 0.6 * behind(S, t) + 1.5 * run) * (1 - 0.25 * ahead(S, t) * (1 - run));
/** the same for a shot from far out, `clear` = how much of the goal he sees: time runs out, or it is a siege. Whoever is ahead does not strike it into somebody's legs */
export const daring = (S: Sim, t: number, dist: number, clear: number) => 1 + smooth(16, 21, dist) * (clear * (1.2 * snipers(S, t) + 0.5 * behind(S, t)) - 0.4 * ahead(S, t) * (1 - clear));
/** and from how far out he thinks of it at all */
export const reach = (S: Sim, t: number) => 31 + 3 * snipers(S, t);
/** Against a person every side takes its time before it shoots from far out (pressure.ts). In a siege it still knows the moment when it is on, 0..1: in front of the area, not from the side, and nobody
 *  between (x, z) and the goal but their keeper. S.lane() counts him as well, and he stands in the way of every shot there is. How long he has to have the ball and how well he strikes it stay as they are. KOLAY has none of it */
export function outlook(S: Sim, t: number, x: number, z: number): number {
  const far = S.rival(t) && !S.ease ? snipers(S, t) : 0, gx = S.goalX(t), D = hypot(gx - x, z); if (!far || D <= RALLY.NEAR || D >= RALLY.HOPE) return 0;
  const place = smooth(RALLY.NEAR, RALLY.NEAR + 4, D) * smooth(RALLY.HOPE, RALLY.HOPE - 5, D) * smooth(0.5, 0.75, Math.abs(gx - x) / D); return place && far * place * smooth(0.2, 0.7, S.lane(x, z, gx, 0, 1 - t, S.mates(1 - t).filter((q) => q.idx)));
}

/** somebody has him all to himself, and there is grass behind that one */
function single(S: Sim, q: Pl): number { let m = 8, who: Pl | null = null; for (const f of S.ps) { const l = f.team === q.team || !f.idx || f.off || f.state === 'down' ? 9 : hypot(f.x - q.x, f.z - q.z); if (l < m) { m = l; who = f; } } return who ? alone(S, q, who) : 0; }
/** from where he stands it is a shot, not a chance: out in front of the area, with nobody in the way */
function range(S: Sim, q: Pl): number { const gx = S.goalX(q.team), D = hypot(gx - q.x, q.z); return D < 15 || D > 29 ? 0 : smooth(29, 25, D) * smooth(0.35, 0.6, Math.abs(gx - q.x) / D) * S.lane(q.x, q.z, gx, 0, 1 - q.team); }
/** What a pass to him is worth to this side on top of what it is worth to everybody, in the coin of bestPass(). The keeper throws it as he always did */
export function taste(S: Sim, p: Pl, q: Pl): number {
  const t = p.team; if (!p.idx || S.manned(t)) return 0; const duel = duellists(S, t), far = snipers(S, t), on = 0.35 * behind(S, t) + 0.7 * counter(S, p);
  return (on && on * clamp(((q.x - p.x) * S.dir[t]) / 14, -1, 1.2)) + (duel && 0.5 * duel * single(S, q)) + (far && 0.9 * Math.max(far * range(S, q), outlook(S, t, q.x, q.z))) + RALLY.ALONG * joins(S, p, q);
}
/** Behind, and not much time left: he does not take it to the goal line first but plays it into the middle from where he is, to somebody who gets his head to it. Null = nobody there who would */
export function early(S: Sim, p: Pl): Pl | null {
  const b = S.ball, t = p.team, d = S.dir[t], away = F.HX - p.x * d; if (behind(S, t) < 0.2 || Math.abs(p.z) < 11 || away < 12 || away > 35) return null; let best: Pl | null = null, bs = 0.35; const gk = S.gk(1 - t);
  for (const q of S.ps) {
    if (q.team !== t || q === p || q.off || q.role === 'DF' || !q.idx || q.state !== 'move' || F.HX - q.x * d > 22 || Math.abs(q.z) > 13 || S.rules.beyond(q)) continue;
    const x = d * Math.min((q.x + q.vx * 0.55) * d + 0.8, F.HX - 4.2), z = q.z + q.vz * 0.55, T = 0.74 + hypot(x - b.x, z - b.z) * 0.021 /* as the boot plays it, see Sim.release */; let them = 9; for (const f of S.ps) if (f.team !== t && f.idx && !f.off && f.state !== 'down') them = Math.min(them, S.eta(f, x, z, 0.7) + 0.15);
    const his = !gk.off && F.HX - x * d < 9.5 && Math.abs(z) < 8.5 && S.eta(gk, x, z, 0.8) + 0.12 < T, v = smooth(0.4, 0, S.eta(q, x, z, 0.5) - T) * lerp(0.2, 1, smooth(-0.7, 0.25, them - T)) * (his ? 0.3 : 1); if (v > bs) { bs = v; best = q; }
  }
  return best;
}
/** how likely he is to play that one at this look */
export const hurry = (S: Sim, t: number) => 0.5 * behind(S, t);
/** Their own men at home while the others attack: behind they come up after the ball and will have a long way back, ahead they stay where nobody gets in behind them. A side that presses together has to be near when the ball is lost. On a counter one man from the middle goes along at a run */
export function commit(S: Sim, p: Pl, plan: { x: number; run?: boolean }) {
  const t = p.team, d = S.dir[t], u = plan.x * d; if (S.slot[p.id]?.k !== 'rest') { if (follows(S, p)) plan.run = true; return; } const up = Math.max(RALLY.REST * behind(S, t), RALLY.SQUEEZE * hunters(S, t) * (1 - gentle(S, t))) - RALLY.HOME * ahead(S, t); if (!up) return;
  plan.x = d * (up > 0 ? Math.max(u, Math.min(u + up, S.ball.x * d - 7, 22)) : Math.max(u + up, 8 - F.HX));
}
