// What two machines agree on before they play each other: clubs, formations, length, sky, dice. Whoever has opened the room proposes it out of his own menu, and nothing of it changes any more. And the proof that both machines make the same match of it.
import { clamp, Rng } from '../core/math.ts';
import { FORMATIONS, type Lineup } from '../formations.ts';
import { SQUADS } from '../game/identity.ts';
import { Sim } from '../game/sim.ts';
import { newInput, type Input } from '../game/types.ts';
import { CHOICES, rules, type DrawRule, type Fixture } from '../match.ts';
import type { TimeOfDay } from '../render/daylight.ts';
import { decode, digest, encode, hex, newHands, STEP } from './frames.ts';
import { Flow } from './flow.ts';

/** what the host has chosen in his menu, with nothing left to chance */
export interface Choice { home: number; away: number; lines: Lineup; /** seconds */ half: number; sky: 0 | 1 | 2; time: TimeOfDay; draw: DrawRule }
/** one match of these two: the how manieth, its dice, and the steps between a button and what it does */
export interface Terms extends Choice { id: number; seed: number; delay: number }

/** seconds a half may take over the net */
const HALF = { MIN: 20, MAX: 1200 } as const;
export const halfTime = (sec: number) => clamp(Math.round(sec), HALF.MIN, HALF.MAX);

/** null = nobody can play that. It comes from another machine: whatever is in there has to be something our own menu could have made */
export function readTerms(x: Readonly<Record<string, unknown>>): Terms | null {
  const { id, seed, delay, home, away, lines, half, sky, time, draw } = x as Partial<Terms>, whole = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi, club = SQUADS.length - 1;
  if (!whole(id, 1, 1e6) || !whole(seed, 0, 0xffffffff) || !whole(delay, 0, 60) || !whole(home, 0, club) || !whole(away, 0, club) || home === away || !whole(half, HALF.MIN, HALF.MAX) || !whole(sky, 0, 2)) return null;
  if (!CHOICES.time.includes(time!) || !CHOICES.draw.includes(draw!) || !Array.isArray(lines) || lines.length !== 2 || !lines.every((f) => FORMATIONS.includes(f))) return null;
  return { id, seed, delay, home, away, lines: [lines[0], lines[1]], half, sky, time, draw } as Terms;
}
/** the same as any other quick match for two */
export const fixture = (t: Choice): Fixture => ({ cup: false, home: t.home, away: t.away, people: 'versus', half: t.half, sky: t.sky, time: t.time, draw: t.draw, level: 1, d: 0 });
/** the match itself, right before its first step. Who plays whom is only for the picture */
export function deal(t: Terms): Sim {
  const S = new Sim({ ...rules(fixture(t)), seed: t.seed, human: true, formations: t.lines }); S.wet = t.sky === 1 ? 1 : 0; S.setPhase('kickoff'); return S;
}

/**
 * The first seconds of this very match, played by dice on both sides. If the two machines do not get the same out of it, they never will: another version of the game, or an engine that counts in another way.
 * It is better to hear that before the kick-off than after half a minute.
 */
export class Trial {
  static readonly STEPS = 900; /** what has come of it, '' = not yet */ sum = '';
  private S: Sim; private R: Rng; private flow = new Flow(); private hands = [newHands(), newHands()]; private pair: [Input, Input] = [newInput(), newInput()]; private n = 0;
  constructor(S: Sim, seed: number) { this.S = S; this.R = new Rng(~seed); }
  /** `n` steps more */
  run(n: number) {
    const { S, R, flow } = this; for (; n > 0 && this.n < Trial.STEPS; n--, this.n++) {
      this.hands.forEach((h, i) => { const was = h.down; if (this.n % 12 === i * 5) { h.mx = R.range(-1, 1); h.mz = R.range(-1, 1); h.flags = R.int(0, 3); h.down = R.chance(0.6) ? 1 << R.int(0, 7) : 0; } h.pressed = h.down & ~was; h.released = was & ~h.down; decode(encode(h), this.pair[i]); });
      flow.before(S); S.step(STEP, this.pair); flow.after(S); S.events.length = 0;
    }
    if (this.n === Trial.STEPS && !this.sum) this.sum = digest(S) + men(S);
  }
}
/** what they can do: a man who is a little quicker elsewhere need not show it in a few seconds */
const men = (S: Sim) => { let h = 0x811c9dc5; for (const c of JSON.stringify(S.ps.map(({ speed, skill, power, left, role, post, fx, fz }) => [speed, skill, power, left, role, post, fx, fz]))) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193); return hex(h, 8); };
