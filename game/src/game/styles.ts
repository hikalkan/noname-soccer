import type { Style } from './types.ts';

/**
 * The ways the computer can play. They belong to no club: in a match both sides go through all of them together, one after the other, and at every moment both have the same one (`Sim.sty`), whoever they are.
 * The dice of the match only say which one is first. Kept apart so the headless tools can hold a match to one of them.
 */
export const STYLES: Style[] = [
  { press: 1, flair: 1, shots: 1, direct: 1 },         // plain: a bit of everything
  { press: 0.85, flair: 2.6, shots: 1, direct: 0.9 },  // dribblers: the man who stands alone
  { press: 1.1, flair: 1, shots: 0.95, direct: 1.7 },  // counter attack: in behind as soon as it is won
  { press: 1.5, flair: 0.6, shots: 1.25, direct: 1.15 }, // pressing together
  { press: 1.25, flair: 1.1, shots: 1.7, direct: 1.2 },  // the siege: long shots
];
/** minutes of the match they keep to one of them: every half has every one of the five once */
export const SPELL = 9;
